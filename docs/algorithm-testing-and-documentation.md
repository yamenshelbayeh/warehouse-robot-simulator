
# Algorithm Testing and Documentation

## Warehouse Robot Simulator

This document explains the main simulation algorithms,
their business rules, and how they are tested.

## 1. A* Pathfinding

A* finds a route between two warehouse positions.

How it works:
1. Start at the robot's current cell.
2. Examine neighboring walkable cells.
3. Estimate the distance to the destination.
4. Prioritize cells using movement cost plus
   estimated remaining distance.
5. Continue until the destination is reached.

The algorithm uses Manhattan distance and supports
movement up, down, left, and right.

It avoids shelves and returns an empty path when
the destination cannot be reached.

Tests include:
- Empty grids
- Blocked destinations
- Obstacles and detours
- Narrow corridors
- Large warehouses
- Invalid positions

## 2. Multi-Robot Coordination

Multiple robots can operate in the same warehouse.

The simulation:
- Maintains each robot's position and state.
- Processes movements in simulation ticks.
- Prioritizes robots by assigned task priority.
- Creates movement reservations.
- Allows robots to wait when movement is unsafe.

Each robot moves at most one cell per tick.

## 3. Collision Avoidance

The system checks for unsafe movement.

Important cases:
- Two robots entering the same cell.
- Two robots exchanging positions.
- A robot entering a blocked or occupied cell.

Unsafe movements are rejected.

Robots can wait instead of moving.

## 4. Deadlock Detection and Recovery

A robot's WaitTicks counter tracks consecutive
ticks when it tries to move but cannot.

The system can detect circular waiting dependencies
between robots after a waiting threshold.

Recovery attempts to move a suitable robot into
an empty neighboring cell outside the congested route.

Recovery is not guaranteed if no safe cell is available.

## 5. Delivery Task Management

Delivery tasks include:
- Pickup location
- Dropoff location
- Load
- Priority
- Status

Pending tasks are ordered by:
1. Higher task priority.
2. Shorter distance to pickup.
3. Task ID when a tie remains.

Robot assignment considers:
- Availability
- Capacity
- Reachable routes
- Battery requirements

Delivery statuses include:
- Pending
- Assigned
- InProgress
- Completed
- Cancelled
- Failed

Successful delivery returns the assigned robot
to the Idle state.

Failed tasks are handled by the backend's
delivery failure logic.

## 6. Backend Integration

The ASP.NET Core backend connects simulation logic
to API requests.

The backend manages:
- Warehouse data
- Robot and task states
- Simulation ticks
- Task assignments
- Movement reservations
- PostgreSQL persistence

Entity Framework Core handles database persistence.

## 7. Testing

Core algorithm tests:

dotnet test backend/Simulation.Tests/Simulation.Tests.csproj

Backend tests:

dotnet test backend/Warehouse.Api.Tests/Warehouse.Api.Tests.csproj

Full project tests:

dotnet test WarehouseRobotSimulator.sln

The test suite includes A*, collision detection,
robot coordination, task scheduling, and
backend integration scenarios.

PostgreSQL integration tests require a configured
test database. Skipped tests must be reported
separately from successful tests.

## 8. Known Limitations

- Safe deadlock recovery requires an available cell.
- Robots may need to wait when routes are congested.
- Database integration requires separate verification.
- Combined behavior must be checked after changes
  to simulation or backend code.

## 9. Final Presentation

A* chooses routes around obstacles.

Multi-robot coordination manages several robots
during the same simulation.

Collision avoidance prevents unsafe movement.

Deadlock recovery attempts to free robots that
are blocking one another.

Delivery management decides which task to assign
and tracks its progress.

Together, these components create the simulation
logic behind the warehouse robot system.
