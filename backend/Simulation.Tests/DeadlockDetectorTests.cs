
using Simulation.Algorithms;
using Xunit;

namespace Simulation.Tests;

public sealed class DeadlockDetectorTests
{
    [Fact]
    public void DetectsTwoRobotsWaitingForEachOther()
    {
        var robots = new[]
        {
            new RobotWaitingDependency(1, 2, 3),
            new RobotWaitingDependency(2, 1, 3)
        };

        var result =
            DeadlockDetector.FindCycleCandidates(robots);

        Assert.Equal(new[] { 1, 2 }, result);
    }

    [Fact]
    public void DoesNotFlagTemporaryWaiting()
    {
        var robots = new[]
        {
            new RobotWaitingDependency(1, 2, 2),
            new RobotWaitingDependency(2, 1, 2)
        };

        var result =
            DeadlockDetector.FindCycleCandidates(robots);

        Assert.Empty(result);
    }

    [Fact]
    public void DoesNotTreatIdleBlockerAsCircularDeadlock()
    {
        var robots = new[]
        {
            new RobotWaitingDependency(1, 2, 5),
            new RobotWaitingDependency(2, null, 0)
        };

        var result =
            DeadlockDetector.FindCycleCandidates(robots);

        Assert.Empty(result);
    }

    [Fact]
    public void DetectsThreeRobotCircularWaiting()
    {
        var robots = new[]
        {
            new RobotWaitingDependency(1, 2, 4),
            new RobotWaitingDependency(2, 3, 4),
            new RobotWaitingDependency(3, 1, 4)
        };

        var result =
            DeadlockDetector.FindCycleCandidates(robots);

        Assert.Equal(new[] { 1, 2, 3 }, result);
    }

    [Fact]
    public void ExcludesRobotWaitingOutsideTheCycle()
    {
        var robots = new[]
        {
            new RobotWaitingDependency(1, 2, 4),
            new RobotWaitingDependency(2, 1, 4),
            new RobotWaitingDependency(3, 1, 5)
        };

        var result =
            DeadlockDetector.FindCycleCandidates(robots);

        // Only robots 1 and 2 form a cycle.
        Assert.Equal(new[] { 1, 2 }, result);
    }

    [Fact]
    public void RequiresEveryCycleParticipantToMeetThreshold()
    {
        var robots = new[]
        {
            new RobotWaitingDependency(1, 2, 3),
            new RobotWaitingDependency(2, 1, 1)
        };

        var result =
            DeadlockDetector.FindCycleCandidates(robots);

        Assert.Empty(result);
    }

    [Fact]
    public void RejectsDuplicateRobotIds()
    {
        var robots = new[]
        {
            new RobotWaitingDependency(1, 2, 3),
            new RobotWaitingDependency(1, 2, 3)
        };

        Assert.Throws<ArgumentException>(() =>
            DeadlockDetector.FindCycleCandidates(robots));
    }
}
