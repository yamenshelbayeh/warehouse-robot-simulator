
namespace Simulation.Algorithms;

// Describes which robot is currently blocking another.
public sealed record RobotWaitingDependency(
    int RobotId,
    int? WaitingForRobotId,
    int WaitTicks
);

public static class DeadlockDetector
{
    // Returns robot IDs participating in possible
    // deadlock cycles.
    public static IReadOnlyList<int> FindCycleCandidates(
        IEnumerable<RobotWaitingDependency> dependencies,
        int threshold = RobotWaitTracker.DefaultWaitThreshold)
    {
        ArgumentNullException.ThrowIfNull(dependencies);

        if (threshold < 1)
        {
            throw new ArgumentOutOfRangeException(
                nameof(threshold));
        }

        var entries = dependencies.ToArray();

        // Validate the supplied robot information.
        foreach (var entry in entries)
        {
            if (entry.RobotId <= 0 ||
                entry.WaitTicks < 0 ||
                entry.WaitingForRobotId is <= 0)
            {
                throw new ArgumentException(
                    "Robot IDs must be positive and waiting counts cannot be negative.",
                    nameof(dependencies));
            }
        }

        if (entries.Select(x => x.RobotId)
            .Distinct().Count() != entries.Length)
        {
            throw new ArgumentException(
                "Each robot must appear only once.",
                nameof(dependencies));
        }

        var robots = entries.ToDictionary(
            x => x.RobotId);

        var visited = new HashSet<int>();
        var candidates = new HashSet<int>();

        foreach (var start in entries.OrderBy(x => x.RobotId))
        {
            if (visited.Contains(start.RobotId))
            {
                continue;
            }

            var path = new List<int>();
            var pathIndexes = new Dictionary<int, int>();

            int? currentId = start.RobotId;

            while (currentId is int id &&
                   robots.TryGetValue(id, out var current) &&
                   current.WaitTicks >= threshold &&
                   !visited.Contains(id))
            {
                // A robot already in this path means
                // we have found a circular dependency.
                if (pathIndexes.TryGetValue(
                    id, out int cycleStart))
                {
                    for (int i = cycleStart;
                         i < path.Count;
                         i++)
                    {
                        candidates.Add(path[i]);
                    }

                    break;
                }

                pathIndexes[id] = path.Count;
                path.Add(id);

                // Ignore invalid self-dependencies.
                if (current.WaitingForRobotId == id)
                {
                    break;
                }

                currentId = current.WaitingForRobotId;
            }

            foreach (int robotId in path)
            {
                visited.Add(robotId);
            }
        }

        return candidates.OrderBy(id => id).ToArray();
    }
}
