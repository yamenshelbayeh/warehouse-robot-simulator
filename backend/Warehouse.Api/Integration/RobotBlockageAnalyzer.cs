
using Simulation.Algorithms;
using Simulation.Models;
using Warehouse.Api.Domain;
using WarehouseModel = Warehouse.Api.Domain.Warehouse;

namespace Warehouse.Api.Integration;

public static class RobotBlockageAnalyzer
{
    public static IReadOnlyList<int> FindPossibleDeadlocks(
        WarehouseModel warehouse,
        ISimulationAlgorithms algorithms,
        int threshold = RobotWaitTracker.DefaultWaitThreshold)
    {
        ArgumentNullException.ThrowIfNull(warehouse);
        ArgumentNullException.ThrowIfNull(algorithms);

        if (threshold < 1)
        {
            throw new ArgumentOutOfRangeException(
                nameof(threshold));
        }

        var activeAssignments = warehouse.Assignments
            .Where(a => a.Active)
            .ToDictionary(a => a.RobotId);

        var tasks = warehouse.Tasks
            .ToDictionary(t => t.Id);

        var occupiedCells = warehouse.Robots
            .ToDictionary(r => r.Position, r => r.Id);

        var dependencies =
            new List<RobotWaitingDependency>();

        foreach (var robot in warehouse.Robots)
        {
            int? blockingRobotId = null;

            bool hasAssignment =
                activeAssignments.TryGetValue(
                    robot.Id, out var assignment);

            bool isMoving =
                robot.State is
                    RobotState.MovingToPickup or
                    RobotState.MovingToDropoff;

            if (hasAssignment &&
                isMoving &&
                robot.WaitTicks >= threshold)
            {
                var task = tasks[assignment!.TaskId];

                var goal =
                    robot.State == RobotState.MovingToPickup
                        ? task.Pickup
                        : task.Dropoff;

                if (robot.Position != goal)
                {
                    var otherPositions = warehouse.Robots
                        .Where(r => r.Id != robot.Id)
                        .Select(r => r.Position)
                        .ToArray();

                    // Can the robot currently move along
                    // a route avoiding other robots?
                    var safePath = algorithms.FindPath(
                        warehouse,
                        robot.Position,
                        goal,
                        otherPositions);

                    if (safePath.Count <= 1)
                    {
                        // Find its preferred route without
                        // treating robots as obstacles.
                        var preferredPath = algorithms.FindPath(
                            warehouse,
                            robot.Position,
                            goal);

                        // Find the first robot occupying
                        // a cell on that preferred route.
                        foreach (var position in
                            preferredPath.Skip(1))
                        {
                            if (occupiedCells.TryGetValue(
                                position, out int occupantId)
                                && occupantId != robot.Id)
                            {
                                blockingRobotId = occupantId;
                                break;
                            }
                        }
                    }
                }
            }

            dependencies.Add(
                new RobotWaitingDependency(
                    robot.Id,
                    blockingRobotId,
                    robot.WaitTicks));
        }

        // Detect circular dependencies between robots
        // that have waited long enough.
        return DeadlockDetector.FindCycleCandidates(
            dependencies,
            threshold);
    }
}
