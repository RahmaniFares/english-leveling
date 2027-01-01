"""Enregistre les phrases anglaises du jeu avec Kokoro (voix naturelles, en local, sans carte graphique).

Usage : python tools/voices.py <dossier du modèle> [nombre maximum de phrases]
Installation (Python 3.10 à 3.13) : pip install kokoro-onnx soundfile faster-whisper, plus ffmpeg.
Le dossier du modèle contient kokoro-v1.0.onnx et voices-v1.0.bin, à télécharger sur
https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0 (Kokoro : licence Apache 2.0).
Les fichiers déjà enregistrés sont gardés : relancer ne traite que les phrases nouvelles.
Pour changer de voix, modifier VOICES et vider le dossier frontend/public/voice/<voix>.
Chaque extrait est réécouté par un modèle de reconnaissance ; ceux qui restent douteux sont listés à la fin.
"""
import json, re, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA, OUT = ROOT / "backend" / "data", ROOT / "frontend" / "public" / "voice"
# Personnage du jeu : (voix Kokoro, accent).
VOICES = {
    "W": ("af_heart", "en-us"),
    "M": ("bm_george", "en-gb"),
    "W2": ("bf_emma", "en-gb"),
}


def key(text):
    """Empreinte cyrb53, la même que clipKey dans core/audio.ts."""
    m = 0xFFFFFFFF
    a, b = 0xDEADBEEF, 0x41C6CE57
    units = text.encode("utf-16-le")
    for i in range(0, len(units), 2):
        c = units[i] | units[i + 1] << 8
        a, b = (a ^ c) * 2654435761 & m, (b ^ c) * 1597334677 & m
    a = ((a ^ a >> 16) * 2246822507 & m) ^ ((b ^ b >> 13) * 3266489909 & m)
    b = ((b ^ b >> 16) * 2246822507 & m) ^ ((a ^ a >> 13) * 3266489909 & m)
    n, digits = 4294967296 * (2097151 & b) + a, ""
    while n:
        n, r = divmod(n, 36)
        digits = "0123456789abcdefghijklmnopqrstuvwxyz"[r] + digits
    return digits or "0"


def phrases():
    """Tout ce que le jeu lit à voix haute et qui est connu d'avance : (voix, texte)."""
    read = lambda name: json.loads((DATA / name).read_text("utf-8-sig"))
    found = {}
    def want(voice, text):
        found[(voice, text)] = None
    def dialogues(node):
        for x in node if isinstance(node, list) else node.values() if isinstance(node, dict) else (): dialogues(x)
        if isinstance(node, dict) and "voice" in node and "text" in node: want(node["voice"], node["text"])
    dialogues(read("courses.json"))
    want("W", "The meeting starts at nine thirty.")  # essai de la vitesse, dans le profil
    for v in read("verbs.json"):
        # Un verbe seul est lu par une seule voix, la plus nette : celle de l'homme avale les mots isolés.
        want("W", "to " + v["base"])
        for voice in ("W", "M"): want(voice, v["example"])
        want("W", f'{v["base"]}, {v["past"][0]}, {v["participle"][0]}')
    for c in read("cards.json"):
        want("W", c["text"])
        want("W", f'{c["text"]}. {c["example"]}')
    def walk(node):
        if isinstance(node, list):
            for x in node: walk(x)
        elif isinstance(node, dict):
            if "example" in node and "meaning" in node: want("W", f'{node["text"]}. {node["example"]}')
            elif "meaning" in node and "text" in node: want("W", node["text"])
            for x in node.values(): walk(x)
    walk(read("courses.json"))
    return list(found)


def write_index():
    index = {v: sorted(f.stem for f in (OUT / v).glob("*.mp3")) for v in VOICES if (OUT / v).exists()}
    (OUT / "index.json").write_text(json.dumps(index, separators=(",", ":")), "utf-8")
    return sum(map(len, index.values()))


def save(voice, text, audio):
    (OUT / voice).mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "f32le", "-ar", "24000", "-ac", "1", "-i", "-",
                    "-af", "silenceremove=start_periods=1:start_threshold=-50dB,loudnorm=I=-18:TP=-2,adelay=60", "-ar", "24000", "-b:a", "48k",
                    str(OUT / voice / f"{key(text)}.mp3")], input=audio.astype("float32").tobytes(), check=True)


def words(text):
    return re.findall(r"[a-z0-9]+", text.lower().replace("'", "").replace("’", ""))


def pronounce(text, accent, speech, forms):
    """Phonèmes du texte, en corrigeant les mots qui s'écrivent pareil mais se disent autrement."""
    say = lambda t: speech.phonemize(t, accent)
    if text in forms:
        # « to » devant la base impose la lecture du verbe : live, use et close seuls seraient lus comme des noms.
        base, *others = text.split(", ")
        others = ["ɹˈɛd" if base == "read" else say(o) for o in others]
        return ", ".join([re.sub(r"^t\S+ ", "", say("to " + base)), *others])
    sounds = say(text)
    sounds = re.sub(r"(klˈ(?:oʊ|əʊ))s(?= ðə)", r"\1z", sounds)
    return re.sub(r"(plˈiːz jˈuː)s", r"\1z", sounds)


def main(work, limit=None):
    import numpy as np, onnxruntime as ort
    from difflib import SequenceMatcher
    from faster_whisper import WhisperModel
    from kokoro_onnx import Kokoro

    options = ort.SessionOptions()
    options.intra_op_num_threads = 4
    session = ort.InferenceSession(str(Path(work) / "kokoro-v1.0.onnx"), options, providers=["CPUExecutionProvider"])
    model = Kokoro.from_session(session, str(Path(work) / "voices-v1.0.bin"))
    ear = WhisperModel("small.en", device="cpu", compute_type="int8", cpu_threads=2, num_workers=3)

    def hears(audio, text):
        """Part du texte retrouvée à l'écoute, de 0 à 1."""
        wave = np.interp(np.arange(0, len(audio), 1.5), np.arange(len(audio)), audio).astype("float32")
        heard = " ".join(s.text for s in ear.transcribe(np.pad(wave, 4000), beam_size=1, without_timestamps=True)[0])
        return SequenceMatcher(None, "".join(words(text)), "".join(words(heard)), False).ratio(), heard.strip()

    forms = {f'{v["base"]}, {v["past"][0]}, {v["participle"][0]}' for v in json.loads((DATA / "verbs.json").read_text("utf-8-sig"))}
    # La conversion en phonèmes n'accepte qu'un appel à la fois : elle est faite avant de répartir le travail.
    todo = [(v, t, pronounce(t, VOICES[v][1], model.tokenizer, forms)) for v, t in phrases() if not (OUT / v / f"{key(t)}.mp3").exists()][:limit]
    print(len(todo), "phrases", flush=True)
    start = time.time()

    def record(job):
        voice, text, sounds = job
        def take(sounds, speed):
            audio = np.asarray(model.create(sounds, voice=VOICES[voice][0], speed=speed, is_phonemes=True)[0]).squeeze()
            return *hears(audio, text), audio
        best = take(sounds, 1.0)
        # Un mot isolé mal reconnu est relu plus lentement ; on garde la prise la plus claire.
        if best[0] < 0.93 and len(text) < 45:
            best = max(best, take(sounds, 0.85), take(sounds.replace(", ", ". ") + ".", 0.85), key=lambda t: t[0])
        score, heard, audio = best
        save(voice, text, audio)
        return score, voice, text, heard

    doubts = []
    with ThreadPoolExecutor(3) as pool:
        for n, result in enumerate(pool.map(record, todo), 1):
            if result[0] < 0.93: doubts.append(result)
            if n % 100 == 0: print(f"{n}/{len(todo)} en {time.time() - start:.0f} s, {write_index()} extraits", flush=True)
    print(write_index(), "extraits", f"{time.time() - start:.0f} s ; à vérifier : {len(doubts)}")
    for score, voice, text, heard in sorted(doubts): print(f"{score:.2f} {voice} {text} => {heard}")


if __name__ == "__main__":
    main(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else None)
