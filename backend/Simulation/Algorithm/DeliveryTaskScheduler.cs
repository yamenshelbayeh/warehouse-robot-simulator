
namespace Simulation.Algorithms;

// Information needed to prioritize a delivery.
public sealed record DeliveryTaskCandidate(
    Guid TaskId,
    int Priority,
    int PickupDistance,
    bool IsPending = true);

public static class DeliveryTaskScheduler
{
    public static IReadOnlyList<DeliveryTaskCandidate>
        OrderPendingTasks(
            IEnumerable<DeliveryTaskCandidate> candidates)
    {
        ArgumentNullException.ThrowIfNull(candidates);

        var tasks = candidates.ToArray();

        // Validate delivery information.
        if (tasks.Any(task =>
            task is null ||
            task.TaskId == Guid.Empty ||
            task.Priority < 0 ||
            task.Priority > 10 ||
            task.PickupDistance < 0))
        {
            throw new ArgumentException(
                "Tasks must have valid IDs, priorities from 0 to 10, and non-negative pickup distances.",
                nameof(candidates));
        }

        // Do not schedule the same task twice.
        if (tasks.Select(task => task.TaskId)
            .Distinct().Count() != tasks.Length)
        {
            throw new ArgumentException(
                "Duplicate delivery tasks are not allowed.",
                nameof(candidates));
        }

        // Schedule only pending deliveries.
        // Higher priority first.
        // Shorter pickup distance breaks ties.
        // Task ID provides deterministic final ordering.
        return tasks
            .Where(task => task.IsPending)
            .OrderByDescending(task => task.Priority)
            .ThenBy(task => task.PickupDistance)
            .ThenBy(task => task.TaskId)
            .ToArray();
    }
}
