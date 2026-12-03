
using Simulation.Algorithms;
using Xunit;

namespace Simulation.Tests;

public class RobotWaitTrackerTests
{
    [Fact]
    public void DetectsThreeConsecutiveWaitingTicks()
    {
        var tracker = new RobotWaitTracker(3);

        tracker.RecordTick(1, true, false);
        tracker.RecordTick(1, true, false);

        Assert.Equal(2, tracker.GetWaitCount(1));
        Assert.False(tracker.NeedsAttention(1));

        tracker.RecordTick(1, true, false);

        Assert.Equal(3, tracker.GetWaitCount(1));
        Assert.True(tracker.NeedsAttention(1));
    }

    [Fact]
    public void MovingRobotResetsWaitingCounter()
    {
        var tracker = new RobotWaitTracker();

        tracker.RecordTick(1, true, false);
        tracker.RecordTick(1, true, false);
        tracker.RecordTick(1, true, false);

        Assert.True(tracker.NeedsAttention(1));

        // Robot successfully moves.
        tracker.RecordTick(1, true, true);

        Assert.Equal(0, tracker.GetWaitCount(1));
        Assert.False(tracker.NeedsAttention(1));
    }

    [Fact]
    public void TracksMultipleRobotsIndependently()
    {
        var tracker = new RobotWaitTracker();

        // Robot 1 waits three times.
        for (int i = 0; i < 3; i++)
        {
            tracker.RecordTick(1, true, false);
        }

        // Robot 2 waits only once.
        tracker.RecordTick(2, true, false);

        Assert.True(tracker.NeedsAttention(1));
        Assert.False(tracker.NeedsAttention(2));

        Assert.Equal(3, tracker.GetWaitCount(1));
        Assert.Equal(1, tracker.GetWaitCount(2));
    }

    [Fact]
    public void IdleRobotDoesNotAccumulateWaits()
    {
        var tracker = new RobotWaitTracker();

        tracker.RecordTick(1, true, false);
        tracker.RecordTick(1, true, false);

        // Robot no longer needs to move.
        tracker.RecordTick(1, false, false);

        Assert.Equal(0, tracker.GetWaitCount(1));
        Assert.False(tracker.NeedsAttention(1));
    }

    [Fact]
    public void InvalidWaitingThresholdIsRejected()
    {
        Assert.Throws<ArgumentOutOfRangeException>(
            () => new RobotWaitTracker(0));
    }
}
