
using Simulation.Algorithms;
using Simulation.Models;
using Xunit;

namespace Simulation.Tests;

public sealed class DeadlockRecoveryPlannerTests
{
    private static WarehouseGrid CreateGrid(
        bool hasPocket = true,
        bool pocketIsStation = false,
        bool hasSecondPocket = false)
    {
        var cells = new CellType[3, 4];

        // Build walls above and below the corridor.
        for (int column = 0; column < 4; column++)
        {
            cells[0, column] = CellType.Shelf;
            cells[2, column] = CellType.Shelf;
        }

        if (hasPocket)
        {
            cells[2, 2] = pocketIsStation
                ? CellType.Pickup
                : CellType.Empty;
        }

        if (hasSecondPocket)
        {
            cells[2, 1] = CellType.Empty;
        }

        return new WarehouseGrid(cells);
    }

    private static Dictionary<
        int, (int Row, int Column)> CreateRobots()
    {
        return new()
        {
            [1] = (1, 1),
            [2] = (1, 2)
        };
    }

    private static (int Row, int Column)[]
        ContestedCorridor()
    {
        return Enumerable.Range(0, 4)
            .Select(column => (Row: 1, Column: column))
            .ToArray();
    }

    [Fact]
    public void FindsSafeSidePocket()
    {
        var move =
            DeadlockRecoveryPlanner.FindSafeSidestep(
                CreateGrid(),
                CreateRobots(),
                new[] { 1, 2 },
                ContestedCorridor());

        Assert.NotNull(move);

        Assert.Equal(2, move.RobotId);
        Assert.Equal((1, 2), move.From);
        Assert.Equal((2, 2), move.To);
    }

    [Fact]
    public void ReturnsNullWhenNoPocketExists()
    {
        var move =
            DeadlockRecoveryPlanner.FindSafeSidestep(
                CreateGrid(hasPocket: false),
                CreateRobots(),
                new[] { 1, 2 },
                ContestedCorridor());

        Assert.Null(move);
    }

    [Fact]
    public void DoesNotMoveIntoOccupiedPocket()
    {
        var robots = CreateRobots();

        // A third robot occupies the side pocket.
        robots[3] = (2, 2);

        var move =
            DeadlockRecoveryPlanner.FindSafeSidestep(
                CreateGrid(),
                robots,
                new[] { 1, 2 },
                ContestedCorridor());

        Assert.Null(move);
    }

    [Fact]
    public void DoesNotUsePickupStationAsPocket()
    {
        var move =
            DeadlockRecoveryPlanner.FindSafeSidestep(
                CreateGrid(pocketIsStation: true),
                CreateRobots(),
                new[] { 1, 2 },
                ContestedCorridor());

        Assert.Null(move);
    }

    [Fact]
    public void HigherRobotIdYieldsFirst()
    {
        var move =
            DeadlockRecoveryPlanner.FindSafeSidestep(
                CreateGrid(hasSecondPocket: true),
                CreateRobots(),
                new[] { 1, 2 },
                ContestedCorridor());

        Assert.NotNull(move);

        // Both robots have a pocket,
        // but robot 2 is selected first.
        Assert.Equal(2, move.RobotId);
        Assert.Equal((2, 2), move.To);
    }

    [Fact]
    public void ReturnsNullForNoRecoveryCandidates()
    {
        var move =
            DeadlockRecoveryPlanner.FindSafeSidestep(
                CreateGrid(),
                CreateRobots(),
                Array.Empty<int>(),
                ContestedCorridor());

        Assert.Null(move);
    }

    [Fact]
    public void RejectsOverlappingRobotPositions()
    {
        var robots = new Dictionary<
            int, (int Row, int Column)>
        {
            [1] = (1, 1),
            [2] = (1, 1)
        };

        Assert.Throws<ArgumentException>(() =>
            DeadlockRecoveryPlanner.FindSafeSidestep(
                CreateGrid(),
                robots,
                new[] { 1, 2 },
                ContestedCorridor()));
    }
}
