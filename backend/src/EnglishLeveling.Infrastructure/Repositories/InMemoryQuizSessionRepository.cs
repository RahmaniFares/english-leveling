using EnglishLeveling.Application.Interfaces.Repositories;
using EnglishLeveling.Application.Quizzes;
using EnglishLeveling.Domain;

namespace EnglishLeveling.Infrastructure.Repositories;

/// <summary>Sessions en cours de tous les joueurs, en mémoire, chacune liée à sa langue. Les plus anciennes sont oubliées au-delà de la capacité.</summary>
public abstract class InMemorySessions<T>(Func<T, Guid> id) where T : class
{
    private const int Capacity = 500;
    private readonly List<(T Session, string Language)> _sessions = [];
    private readonly object _lock = new();

    public void Add(T session)
    {
        lock (_lock)
        {
            _sessions.Add((session, Learning.Current));
            if (_sessions.Count > Capacity) _sessions.RemoveAt(0);
        }
    }

    public T? Find(Guid key)
    {
        lock (_lock) return _sessions.Find(s => id(s.Session) == key && s.Language == Learning.Current).Session;
    }

    public void Remove(Guid key)
    {
        lock (_lock) _sessions.RemoveAll(s => id(s.Session) == key);
    }
}

public sealed class InMemoryQuizSessionRepository() : InMemorySessions<QuizSession>(s => s.Id), IQuizSessionRepository;

public sealed class InMemoryTrainingSessionRepository() : InMemorySessions<TrainingSession>(s => s.Id), ITrainingSessionRepository;
