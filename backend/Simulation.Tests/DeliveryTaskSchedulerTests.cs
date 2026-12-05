
using Simulation.Algorithms;
using Xunit;

namespace Simulation.Tests;

public sealed class DeliveryTaskSchedulerTests
{
    [Fact]
    public void HigherPriorityTasksComeFirst()
    {
        var low = new DeliveryTaskCandidate(
            Guid.NewGuid(), 2, 1);

        var high = new DeliveryTaskCandidate(
            Guid.NewGuid(), 10, 8);

        var result =
            DeliveryTaskScheduler.OrderPendingTasks(
                new[] { low, high });

        Assert.Equal(high.TaskId, result[0].TaskId);
        Assert.Equal(low.TaskId, result[1].TaskId);
    }

    [Fact]
    public void ShorterDistanceBreaksPriorityTie()
    {
        var far = new DeliveryTaskCandidate(
            Guid.NewGuid(), 8, 9);

        var near = new DeliveryTaskCandidate(
            Guid.NewGuid(), 8, 3);

        var result =
            DeliveryTaskScheduler.OrderPendingTasks(
                new[] { far, near });

        Assert.Equal(near.TaskId, result[0].TaskId);
        Assert.Equal(far.TaskId, result[1].TaskId);
    }

    [Fact]
    public void CompletedTasksAreExcluded()
    {
        var pending = new DeliveryTaskCandidate(
            Guid.NewGuid(), 1, 5);

        var completed = new DeliveryTaskCandidate(
            Guid.NewGuid(), 10, 1, false);

        var result =
            DeliveryTaskScheduler.OrderPendingTasks(
                new[] { completed, pending });

        Assert.Single(result);
        Assert.Equal(pending.TaskId, result[0].TaskId);
    }

    [Fact]
    public void SamePriorityAndDistanceUseTaskId()
    {
        var first = new DeliveryTaskCandidate(
            Guid.Parse(
                "00000000-0000-0000-0000-000000000001"),
            5, 3);

        var second = new DeliveryTaskCandidate(
            Guid.Parse(
                "00000000-0000-0000-0000-000000000002"),
            5, 3);

        var result =
            DeliveryTaskScheduler.OrderPendingTasks(
                new[] { second, first });

        Assert.Equal(first.TaskId, result[0].TaskId);
        Assert.Equal(second.TaskId, result[1].TaskId);
    }

    [Fact]
    public void EmptyTaskListReturnsEmptyResult()
    {
        var result =
            DeliveryTaskScheduler.OrderPendingTasks(
                Array.Empty<DeliveryTaskCandidate>());

        Assert.Empty(result);
    }

    [Fact]
    public void DuplicateTasksAreRejected()
    {
        var id = Guid.NewGuid();

        var tasks = new[]
        {
            new DeliveryTaskCandidate(id, 5, 2),
            new DeliveryTaskCandidate(id, 8, 3)
        };

        Assert.Throws<ArgumentException>(() =>
            DeliveryTaskScheduler.OrderPendingTasks(
                tasks));
    }

    [Fact]
    public void InvalidPriorityIsRejected()
    {
        var tasks = new[]
        {
            new DeliveryTaskCandidate(
                Guid.NewGuid(), 11, 3)
        };

        Assert.Throws<ArgumentException>(() =>
            DeliveryTaskScheduler.OrderPendingTasks(
                tasks));
    }

    [Fact]
    public void NegativeDistanceIsRejected()
    {
        var tasks = new[]
        {
            new DeliveryTaskCandidate(
                Guid.NewGuid(), 5, -1)
        };

        Assert.Throws<ArgumentException>(() =>
            DeliveryTaskScheduler.OrderPendingTasks(
                tasks));
    }
}
