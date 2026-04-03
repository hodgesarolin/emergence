---
name: test-before-delivering
description: Always test features in browser before saying they're done - user got burned by untested code
type: feedback
---

Test every feature before telling the user it works. Don't just validate syntax — actually run the game in the browser and verify functionality.

**Why:** User was frustrated that Evolution Lab was broken (innerHTML += destroying event listeners), visuals weren't showing, pause/save didn't work, and features were claimed as done without verification.

**How to apply:** After making changes, use a test script or open the game and trace through the code paths. Check for: event handler survival, alpha state leaks, missing UI elements, broken transitions between stages.
