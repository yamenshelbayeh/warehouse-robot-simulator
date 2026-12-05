
using Simulation.Models;

namespace Simulation.Algorithms;

// Represents one proposed recovery movement.
public sealed record RecoveryMove(
    int RobotId,
    (int Row, int Column) From,
    (int Row, int Column) To);

public static class DeadlockRecoveryPlanner
{
    // Robots may move only one cell per tick.
    private static readonly (int Row, int Column)[]
        Directions =
        [
            (-1, 0),
            (1, 0),
            (0, -1),
            (0, 1)
        ];

    public static RecoveryMove? FindSafeSidestep(
        WarehouseGrid grid,
        IReadOnlyDictionary<
            int, (int Row, int Column)> robotPositions,
        IEnumerable<int> candidateRobotIds,
        IEnumerable<
            (int Row, int Column)> contestedRouteCells)
    {
        ArgumentNullException.ThrowIfNull(grid);
        ArgumentNullException.ThrowIfNull(robotPositions);
        ArgumentNullException.ThrowIfNull(candidateRobotIds);
        ArgumentNullException.ThrowIfNull(contestedRouteCells);

        // Validate existing robot positions.
        foreach (var robot in robotPositions)
        {
            if (robot.Key <= 0 ||
                !grid.IsWalkable(
                    robot.Value.Row,
                    robot.Value.Column))
            {
                throw new ArgumentException(
                    "Robot IDs must be positive and positions must be walkable.",
                    nameof(robotPositions));
            }
        }

        var occupiedCells =
            robotPositions.Values.ToHashSet();

        if (occupiedCells.Count != robotPositions.Count)
        {
            throw new ArgumentException(
                "Two robots cannot occupy the same cell.",
                nameof(robotPositions));
        }

        // These are cells on the congested routes.
        // Recovery should move a robot OFF those routes.
        var contestedCells =
            contestedRouteCells.ToHashSet();

        // For now, the higher robot ID yields first.
        // Task priority will be considered when
        // integrating this with the backend.
        var candidates = candidateRobotIds
            .Distinct()
            .OrderByDescending(id => id)
            .ToArray();

        foreach (int robotId in candidates)
        {
            if (!robotPositions.TryGetValue(
                robotId, out var current))
            {
                throw new ArgumentException(
                    "A candidate robot was not found.",
                    nameof(candidateRobotIds));
            }

            // Only move robots blocking the congested route.
            if (!contestedCells.Contains(current))
            {
                continue;
            }

            foreach (var direction in Directions)
            {
                var next = (
                    Row: current.Row + direction.Row,
                    Column: current.Column + direction.Column);

                // Reject walls and out-of-bounds cells.
                if (!grid.IsWalkable(next.Row, next.Column))
                {
                    continue;
                }

                // Only use empty floor cells as pockets.
                if (grid.Cells[next.Row, next.Column]
                    != CellType.Empty)
                {
                    continue;
                }

                // Never enter an occupied robot cell.
                if (occupiedCells.Contains(next))
                {
                    continue;
                }

                // Do not move into another contested
                // route cell.
                if (contestedCells.Contains(next))
                {
                    continue;
                }

                return new RecoveryMove(
                    robotId,
                    current,
                    next);
            }
        }

        // No suitable side pocket was found.
        return null;
    }
}
