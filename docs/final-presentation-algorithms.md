# Warehouse Robot Simulator — Algorithm Presentation Notes

### 1. Introduction

"My responsibility in this project was developing the simulation algorithms. These algorithms help the robots find routes, avoid collisions, and complete delivery tasks inside the warehouse."

### 2. A* Pathfinding

"We use the A* algorithm to find efficient routes between locations. It looks at the warehouse grid, avoids obstacles like shelves, and finds a short route to the destination."

### 3. Multi-Robot Coordination

"Our system supports multiple robots moving in the same warehouse. We manage their movements step by step so they can work on different delivery tasks."

### 4. Collision Avoidance

"To avoid collisions, the system checks where each robot wants to move. If two robots could collide, an unsafe movement is rejected, and a robot may wait."

### 5. Deadlock Detection

"Sometimes robots can block each other and remain stuck. Our system tracks how long robots wait and can detect situations where they are blocking one another. It then tries to find a safe movement to reduce the blockage."

### 6. Delivery Task Management

"The system manages delivery requests by considering task priority, robot availability, distance, battery, and capacity. After a robot receives a task, it travels to the pickup location and then to the delivery destination."

### 7. Testing

"We created automated tests for the algorithms. These tests check situations such as blocked routes, multiple robots, collisions, and delivery completion. This helps us detect errors before using the system."

### 8. Conclusion

"By combining these algorithms, we created the logic that controls how robots move and complete tasks inside our warehouse simulator."