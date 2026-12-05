

namespace Simulation.Algorithms;

public sealed class RobotWaitTracker
{
    public const int DefaultWaitThreshold = 3;

    private readonly Dictionary<int, int> waitCounts = new();

    public int WaitThreshold { get; }

    public RobotWaitTracker(
        int waitThreshold = DefaultWaitThreshold)
    {
        if (waitThreshold < 1)
        {
            throw new ArgumentOutOfRangeException(
                nameof(waitThreshold));
        }

        WaitThreshold = waitThreshold;
    }

    // Calculate the next waiting count.
    // The backend can use this without keeping
    // a tracker object alive between API requests.
    public static int CalculateNextCount(
        int previousCount,
        bool isTryingToMove,
        bool moved)
    {
        if (previousCount < 0)
        {
            throw new ArgumentOutOfRangeException(
                nameof(previousCount));
        }

        if (!isTryingToMove || moved)
        {
            return 0;
        }

        if (previousCount == int.MaxValue)
        {
            return int.MaxValue;
        }

        return previousCount + 1;
    }

    // Check whether a robot has waited too long.
    public static bool NeedsAttentionAfter(
        int waitCount,
        int threshold = DefaultWaitThreshold)
    {
        if (waitCount < 0)
        {
            throw new ArgumentOutOfRangeException(
                nameof(waitCount));
        }

        if (threshold < 1)
        {
            throw new ArgumentOutOfRangeException(
                nameof(threshold));
        }

        return waitCount >= threshold;
    }

    // Original tracker API, kept for existing tests.
    public void RecordTick(
        int robotId,
        bool isTryingToMove,
        bool moved)
    {
        if (robotId <= 0)
        {
            throw new ArgumentOutOfRangeException(
                nameof(robotId));
        }

        int nextCount = CalculateNextCount(
            GetWaitCount(robotId),
            isTryingToMove,
            moved);

        if (nextCount == 0)
        {
            waitCounts.Remove(robotId);
        }
        else
        {
            waitCounts[robotId] = nextCount;
        }
    }

    public int GetWaitCount(int robotId)
    {
        return waitCounts.TryGetValue(
            robotId,
            out int count) ? count : 0;
    }

    public bool NeedsAttention(int robotId)
    {
        return NeedsAttentionAfter(
            GetWaitCount(robotId),
            WaitThreshold);
    }
}

