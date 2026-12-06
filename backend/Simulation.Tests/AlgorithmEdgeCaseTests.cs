using Simulation.Algorithms;
using Simulation.Models;

namespace Simulation.Tests;

public sealed class AlgorithmEdgeCaseTests
{
    [Theory]
    [InlineData(int.MaxValue - 1, true, false, int.MaxValue)]
    [InlineData(int.MaxValue, true, false, int.MaxValue)]
    [InlineData(int.MaxValue, true, true, 0)]
    [InlineData(int.MaxValue, false, false, 0)]
    public void WaitCountSaturatesAndCanStillReset(int count, bool trying, bool moved, int expected)
        => Assert.Equal(expected, RobotWaitTracker.CalculateNextCount(count, trying, moved));

    [Fact]
    public void InvalidWaitInputsAreRejectedWithoutChangingTrackedRobots()
    {
        var tracker = new RobotWaitTracker(1);
        tracker.RecordTick(7, true, false);
        Assert.Throws<ArgumentOutOfRangeException>("robotId", () => tracker.RecordTick(0, true, false));
        Assert.Throws<ArgumentOutOfRangeException>("previousCount", () => RobotWaitTracker.CalculateNextCount(-1, false, false));
        Assert.Throws<ArgumentOutOfRangeException>("waitCount", () => RobotWaitTracker.NeedsAttentionAfter(-1));
        Assert.Throws<ArgumentOutOfRangeException>("threshold", () => RobotWaitTracker.NeedsAttentionAfter(0, 0));
        Assert.True(tracker.NeedsAttention(7));
        Assert.False(tracker.NeedsAttention(8));
    }

    [Theory]
    [InlineData(0, null, 3)]
    [InlineData(1, null, -1)]
    [InlineData(1, 0, 3)]
    public void DetectorRejectsMalformedDependency(int id, int? blockedBy, int ticks)
        => Assert.Throws<ArgumentException>("dependencies",
            () => DeadlockDetector.FindCycleCandidates([new(id, blockedBy, ticks)]));

    [Fact]
    public void DetectorRejectsMissingInputAndNonpositiveThreshold()
    {
        Assert.Throws<ArgumentNullException>("dependencies", () => DeadlockDetector.FindCycleCandidates(null!));
        Assert.Throws<ArgumentOutOfRangeException>("threshold", () => DeadlockDetector.FindCycleCandidates([], 0));
    }

    [Fact]
    public void DetectorIsolatesDisjointCyclesFromTailsAndInvalidBlockers()
    {
        RobotWaitingDependency[] graph =
        [
            new(9, 4, 6), new(1, 3, 5), new(3, 4, 5), new(4, 3, 5),
            new(8, 7, 5), new(7, 8, 5), new(2, 99, 5), new(5, 5, 8),
            new(6, null, 5)
        ];
        Assert.Equal(new[] { 3, 4, 7, 8 }, DeadlockDetector.FindCycleCandidates(graph, 5));
        Assert.Empty(DeadlockDetector.FindCycleCandidates(graph, 6));
    }

    [Theory]
    [InlineData(0, 0, 0)]
    [InlineData(1, -1, 0)]
    [InlineData(1, 0, 1)]
    public void RecoveryRejectsInvalidRobotPositions(int id, int row, int column)
    {
        var grid = new WarehouseGrid(new[,] { { CellType.Empty, CellType.Shelf } });
        var positions = new Dictionary<int, (int, int)> { [id] = (row, column) };
        Assert.Throws<ArgumentException>("robotPositions",
            () => DeadlockRecoveryPlanner.FindSafeSidestep(grid, positions, [id], [(0, 0)]));
    }

    [Fact]
    public void RecoveryRejectsUnknownCandidateAndNullArguments()
    {
        var grid = new WarehouseGrid(new CellType[1, 1]);
        var positions = new Dictionary<int, (int, int)> { [1] = (0, 0) };
        Assert.Throws<ArgumentException>("candidateRobotIds",
            () => DeadlockRecoveryPlanner.FindSafeSidestep(grid, positions, [2], [(0, 0)]));
        Assert.Throws<ArgumentNullException>("grid",
            () => DeadlockRecoveryPlanner.FindSafeSidestep(null!, positions, [], []));
        Assert.Throws<ArgumentNullException>("robotPositions",
            () => DeadlockRecoveryPlanner.FindSafeSidestep(grid, null!, [], []));
        Assert.Throws<ArgumentNullException>("candidateRobotIds",
            () => DeadlockRecoveryPlanner.FindSafeSidestep(grid, positions, null!, []));
        Assert.Throws<ArgumentNullException>("contestedRouteCells",
            () => DeadlockRecoveryPlanner.FindSafeSidestep(grid, positions, [], null!));
    }

    [Fact]
    public void RecoveryFallsBackToLowerIdWhenHigherIdsAreOffRouteOrTrapped()
    {
        var grid = new WarehouseGrid(new[,]
        {
            { CellType.Empty, CellType.Shelf, CellType.Dropoff, CellType.Shelf },
            { CellType.Empty, CellType.Empty, CellType.Empty, CellType.Shelf },
            { CellType.Shelf, CellType.Shelf, CellType.Shelf, CellType.Empty }
        });
        var positions = new Dictionary<int, (int, int)> { [1] = (1, 0), [2] = (1, 2), [3] = (2, 3) };
        var proposed = DeadlockRecoveryPlanner.FindSafeSidestep(
            grid, positions, [1, 2, 3, 2], [(1, 0), (1, 1), (1, 2)]);
        Assert.Equal(new RecoveryMove(1, (1, 0), (0, 0)), proposed);
    }

    [Fact]
    public void FollowingIntoVacatedCellIsNotAnEdgeSwap()
        => Assert.False(CollisionAvoidance.HasCollision((0, 0), (0, 1), (0, 1), (0, 2)));

    [Fact]
    public void TaskAssignerSkipsIsolatedRobotEvenIfItIsGeometricallyCloser()
    {
        var grid = new WarehouseGrid(new[,]
        {
            { CellType.Empty, CellType.Shelf, CellType.Pickup },
            { CellType.Shelf, CellType.Shelf, CellType.Empty },
            { CellType.Empty, CellType.Empty, CellType.Empty }
        });
        var isolated = new Robot { Id = 1, Row = 0, Column = 0 };
        var reachable = new Robot { Id = 2, Row = 2, Column = 0 };
        Assert.Same(reachable, TaskAssigner.FindBestRobot(grid, [isolated, reachable], (0, 2)));
        Assert.Null(TaskAssigner.FindBestRobot(grid, [isolated], (0, 2)));
    }
}
