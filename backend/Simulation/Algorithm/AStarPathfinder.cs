

using Simulation.Models;

namespace Simulation.Algorithms;

public static class AStarPathfinder
{
    // Reuse movement directions instead of recreating them
    private static readonly (int Dr, int Dc)[] Directions =
    {
        (-1, 0), // Up
        (1, 0),  // Down
        (0, -1), // Left
        (0, 1)   // Right
    };

    public static List<(int Row, int Column)> FindPath(
        WarehouseGrid grid,
        (int Row, int Column) start,
        (int Row, int Column) goal)
    {
        ArgumentNullException.ThrowIfNull(grid);

        // Reject invalid or blocked positions
        if (!grid.IsWalkable(start.Row, start.Column) ||
            !grid.IsWalkable(goal.Row, goal.Column))
        {
            return new();
        }

        // Already at the destination
        if (start == goal)
        {
            return new() { start };
        }

        var open = new PriorityQueue<
            ((int Row, int Column) Cell, int Distance), int>();

        var cameFrom = new Dictionary<
            (int Row, int Column),
            (int Row, int Column)>();

        var gScore = new Dictionary<
            (int Row, int Column), int>
        {
            [start] = 0
        };

        open.Enqueue(
            (start, 0),
            Heuristic(start, goal));

        while (open.TryDequeue(out var entry, out _))
        {
            var current = entry.Cell;

            // Skip outdated queue entries
            if (!gScore.TryGetValue(
                    current, out int currentDistance) ||
                entry.Distance != currentDistance)
            {
                continue;
            }

            // Destination reached
            if (current == goal)
            {
                return ReconstructPath(cameFrom, current);
            }

            foreach (var (dr, dc) in Directions)
            {
                var next = (
                    Row: current.Row + dr,
                    Column: current.Column + dc
                );

                if (!grid.IsWalkable(next.Row, next.Column))
                {
                    continue;
                }

                int newDistance = currentDistance + 1;

                // Only update when a shorter route is found
                if (gScore.TryGetValue(
                        next, out int oldDistance) &&
                    newDistance >= oldDistance)
                {
                    continue;
                }

                cameFrom[next] = current;
                gScore[next] = newDistance;

                int priority =
                    newDistance + Heuristic(next, goal);

                open.Enqueue((next, newDistance), priority);
            }
        }

        // No valid route exists
        return new();
    }

    private static List<(int Row, int Column)> ReconstructPath(
        Dictionary<
            (int Row, int Column),
            (int Row, int Column)> cameFrom,
        (int Row, int Column) current)
    {
        var path = new List<(int Row, int Column)>
        {
            current
        };

        while (cameFrom.TryGetValue(
            current, out var previous))
        {
            current = previous;
            path.Add(current);
        }

        path.Reverse();
        return path;
    }

    private static int Heuristic(
        (int Row, int Column) a,
        (int Row, int Column) b)
    {
        return Math.Abs(a.Row - b.Row) +
               Math.Abs(a.Column - b.Column);
    }
}

