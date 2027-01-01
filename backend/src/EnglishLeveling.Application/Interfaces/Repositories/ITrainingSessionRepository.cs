using EnglishLeveling.Application.Quizzes;

namespace EnglishLeveling.Application.Interfaces.Repositories;

public interface ITrainingSessionRepository
{
    void Add(TrainingSession session);
    TrainingSession? Find(Guid id);
    void Remove(Guid id);
}
