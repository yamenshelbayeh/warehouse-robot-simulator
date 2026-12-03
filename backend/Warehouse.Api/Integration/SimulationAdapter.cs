
using Simulation.Algorithms;
using Simulation.Models;
using Warehouse.Api.Domain;
using WarehouseModel = Warehouse.Api.Domain.Warehouse;

namespace Warehouse.Api.Integration;

public sealed class SimulationAdapter : ISimulationAlgorithms
{
    public IReadOnlyList<Position> FindPath(
        WarehouseModel warehouse,
        Position start,
        Position goal,
        IEnumerable<Position>? blocked = null)
        => AStarPathfinder.FindPath(
            BuildGrid(warehouse, blocked),
            (start.Row, start.Column),
            (goal.Row, goal.Column))
            .Select(p => new Position(p.Row, p.Column))
            .ToArray();

    public int? FindBestRobot(
        WarehouseModel warehouse,
        IEnumerable<WarehouseRobot> eligible,
        Position pickup)
        => TaskAssigner.FindBestRobot(
            BuildGrid(warehouse),
            eligible.Select(r => new Robot
            {
                Id = r.Id,
                Row = r.Row,
                Column = r.Column,
                State = r.State,
                CarryingItem = r.CarryingItem
            }),
            (pickup.Row, pickup.Column))?.Id;

    public bool HasCollision(
        Position current,
        Position next,
        Position otherCurrent,
        Position otherNext)
        => CollisionAvoidance.HasCollision(
            (current.Row, current.Column),
            (next.Row, next.Column),
            (otherCurrent.Row, otherCurrent.Column),
            (otherNext.Row, otherNext.Column));

    // NEW: Find one possible sidestep for robots
    // involved in a circular waiting situation.
    public (int RobotId, Position Target)? FindRecoveryMove(
        WarehouseModel warehouse)
    {
        var candidates =
            RobotBlockageAnalyzer.FindPossibleDeadlocks(
                warehouse, this);

        if (candidates.Count == 0)
        {
            return null;
        }

        var active = warehouse.Assignments
            .Where(a => a.Active)
            .ToDictionary(a => a.RobotId);

        var contestedCells =
            new HashSet<(int Row, int Column)>();

        foreach (int robotId in candidates)
        {
            if (!active.TryGetValue(
                robotId, out var assignment))
            {
                continue;
            }

            var robot = warehouse.Robots.Single(
                r => r.Id == robotId);

            var task = warehouse.Tasks.Single(
                t => t.Id == assignment.TaskId);

            Position goal =
                robot.State == RobotState.MovingToPickup
                    ? task.Pickup
                    : task.Dropoff;

            // Add the robot's preferred route
            // to the congested region.
            var route = FindPath(
                warehouse,
                robot.Position,
                goal);

            foreach (var cell in route)
            {
                contestedCells.Add(
                    (cell.Row, cell.Column));
            }
        }

        if (contestedCells.Count == 0)
        {
            return null;
        }

        var positions = warehouse.Robots.ToDictionary(
            r => r.Id,
            r => (r.Row, r.Column));

        // Use Erfan's recovery planner to find
        // a free floor cell outside those routes.
        var move =
            DeadlockRecoveryPlanner.FindSafeSidestep(
                BuildGrid(warehouse),
                positions,
                candidates,
                contestedCells);

        if (move is null)
        {
            return null;
        }

        return (
            move.RobotId,
            new Position(move.To.Row, move.To.Column));
    }

    private static WarehouseGrid BuildGrid(
        WarehouseModel warehouse,
        IEnumerable<Position>? blocked = null)
    {
        var cells = new CellType[
            warehouse.Rows,
            warehouse.Columns];

        foreach (var cell in warehouse.Cells)
        {
            cells[cell.Row, cell.Column] = cell.Type;
        }

        foreach (var position in blocked ?? [])
        {
            cells[position.Row, position.Column] =
                CellType.Shelf;
        }

        return new WarehouseGrid(cells);
    }
}

