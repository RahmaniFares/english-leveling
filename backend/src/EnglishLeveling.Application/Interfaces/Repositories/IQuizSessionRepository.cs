using EnglishLeveling.Application.Quizzes;

namespace EnglishLeveling.Application.Interfaces.Repositories;

public interface IQuizSessionRepository
{
    void Add(QuizSession session);
    QuizSession? Find(Guid id);
    void Remove(Guid id);
}
