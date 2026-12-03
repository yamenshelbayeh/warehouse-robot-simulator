
namespace Simulation.Algorithms;

public sealed class RobotWaitTracker
{
    private readonly Dictionary<int, int> waitCounts = new();

    public int WaitThreshold { get; }

    public RobotWaitTracker(int waitThreshold = 3)
    {
        if (waitThreshold < 1)
        {
            throw new ArgumentOutOfRangeException(
                nameof(waitThreshold));
        }

        WaitThreshold = waitThreshold;
    }

    // Records what happened to a robot during one tick.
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

        // Reset the counter when the robot moves
        // or no longer needs to move.
        if (!isTryingToMove || moved)
        {
            waitCounts.Remove(robotId);
            return;
        }

        int previous = GetWaitCount(robotId);

        if (previous < int.MaxValue)
        {
            waitCounts[robotId] = previous + 1;
        }
    }

    // Returns the number of consecutive waiting ticks.
    public int GetWaitCount(int robotId)
    {
        return waitCounts.TryGetValue(
            robotId, out int count) ? count : 0;
    }

    // Flags robots that have waited too long.
    public bool NeedsAttention(int robotId)
    {
        return GetWaitCount(robotId) >= WaitThreshold;
    }
}
