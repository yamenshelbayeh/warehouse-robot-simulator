
using Simulation.Algorithms;
using Simulation.Models;
using Xunit;

namespace Simulation.Tests;

public class AStarPathfinderTests
{
    [Fact]
    public void FindsPathThroughEmptyGrid()
    {
        var grid = new WarehouseGrid(new CellType[,]
        {
            { CellType.Empty, CellType.Empty, CellType.Empty },
            { CellType.Empty, CellType.Empty, CellType.Empty },
            { CellType.Empty, CellType.Empty, CellType.Empty }
        });

        var path = AStarPathfinder.FindPath(
            grid, (0, 0), (2, 2));

        Assert.Equal(5, path.Count);
        Assert.Equal((0, 0), path[0]);
        Assert.Equal((2, 2), path[^1]);
    }

    [Fact]
    public void AvoidsShelves()
    {
        var grid = SampleWarehouse.Create();

        var path = AStarPathfinder.FindPath(
            grid, (0, 0), (3, 4));

        Assert.NotEmpty(path);

        foreach (var cell in path)
        {
            Assert.True(
                grid.IsWalkable(cell.Row, cell.Column));
        }
    }

    [Fact]
    public void ReturnsEmptyPathWhenGoalIsBlocked()
    {
        var grid = SampleWarehouse.Create();

        var path = AStarPathfinder.FindPath(
            grid, (0, 0), (1, 1));

        Assert.Empty(path);
    }

    [Fact]
    public void StartEqualsGoalReturnsSingleCell()
    {
        var grid = SampleWarehouse.Create();

        var path = AStarPathfinder.FindPath(
            grid, (0, 0), (0, 0));

        Assert.Single(path);
        Assert.Equal((0, 0), path[0]);
    }

    [Fact]
    public void ReturnsEmptyPathWhenGoalIsUnreachable()
    {
        var grid = new WarehouseGrid(new CellType[,]
        {
            { CellType.Empty, CellType.Shelf, CellType.Empty },
            { CellType.Shelf, CellType.Shelf, CellType.Empty },
            { CellType.Empty, CellType.Empty, CellType.Empty }
        });

        var path = AStarPathfinder.FindPath(
            grid, (0, 0), (2, 2));

        Assert.Empty(path);
    }

    // NEW TEST 1: Long obstacle requiring a detour
    [Fact]
    public void FindsShortestDetourAroundShelves()
    {
        var E = CellType.Empty;
        var S = CellType.Shelf;

        var grid = new WarehouseGrid(new CellType[,]
        {
            { E, E, E, E, E },
            { S, S, S, S, E },
            { E, E, E, E, E }
        });

        var path = AStarPathfinder.FindPath(
            grid, (0, 0), (2, 0));

        Assert.Equal(11, path.Count);
        AssertValidPath(grid, path);
    }

    // NEW TEST 2: Narrow warehouse corridors
    [Fact]
    public void NavigatesThroughNarrowCorridors()
    {
        var E = CellType.Empty;
        var S = CellType.Shelf;

        var grid = new WarehouseGrid(new CellType[,]
        {
            { E, E, E, E, E },
            { S, S, S, S, E },
            { E, E, E, E, E },
            { E, S, S, S, S },
            { E, E, E, E, E }
        });

        var path = AStarPathfinder.FindPath(
            grid, (0, 0), (4, 4));

        Assert.Equal(17, path.Count);
        Assert.Contains((1, 4), path);
        Assert.Contains((3, 0), path);
        AssertValidPath(grid, path);
    }

    // NEW TEST 3: Larger warehouse
    [Fact]
    public void FindsShortestPathInLargeWarehouse()
    {
        var cells = new CellType[30, 30];
        var grid = new WarehouseGrid(cells);

        var path = AStarPathfinder.FindPath(
            grid, (0, 0), (29, 29));

        Assert.Equal(59, path.Count);
        Assert.Equal((0, 0), path[0]);
        Assert.Equal((29, 29), path[^1]);

        AssertValidPath(grid, path);
    }

    // NEW TEST 4: Invalid starting positions
    [Fact]
    public void RejectsBlockedAndInvalidPositions()
    {
        var grid = SampleWarehouse.Create();

        var blockedStart = AStarPathfinder.FindPath(
            grid, (1, 1), (3, 4));

        var invalidStart = AStarPathfinder.FindPath(
            grid, (-1, 0), (3, 4));

        var invalidGoal = AStarPathfinder.FindPath(
            grid, (0, 0), (100, 100));

        Assert.Empty(blockedStart);
        Assert.Empty(invalidStart);
        Assert.Empty(invalidGoal);
    }

    // Helper: verify that every step is safe and adjacent
    private static void AssertValidPath(
        WarehouseGrid grid,
        List<(int Row, int Column)> path)
    {
        Assert.NotEmpty(path);

        foreach (var cell in path)
        {
            Assert.True(
                grid.IsWalkable(cell.Row, cell.Column));
        }

        for (int i = 1; i < path.Count; i++)
        {
            int distance =
                Math.Abs(path[i].Row - path[i - 1].Row) +
                Math.Abs(path[i].Column - path[i - 1].Column);

            Assert.Equal(1, distance);
        }
    }
}

