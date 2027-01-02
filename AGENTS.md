# Rules for agents

## Never create or change a game rule without explicit authorization

This covers movement, collision, depth, dropping, landing, turning, ink, and anything else that changes how the game plays.

**With FEZ depth on,** the game follows the FEZ developer logs: the Collision and Physics post and the "Cubes All the Way Down" talk, both linked in `docs/depth-rules.md`. Read them before proposing anything. Do not create or change a rule that departs from them without authorization.

**With FEZ depth off,** and for every rule of our own, the written rules are `docs/depth-rules.md` and the decision table in `SPEC.md`. Do not break or change one without authorization either.

Before building, even when disarmyouwitha asked for the change:

1. **Warn.** Start with `WARNING: this changes a rule`. Name the rule, and say how it should work according to FEZ or to our own docs.
2. **Show the worst case.** Work out on a real level what the change allows, such as how far off the floor she could stand, and say it plainly.
3. **Say what else it touches:** walking, jumping, landing, dropping, climbing, turning and ink, with FEZ depth on and off.
4. **Recommend one option, then wait** for an explicit yes to that change. A bug report, a question or a complaint is not a yes.

If two requests conflict, say so. Do not quietly pick one.

Afterwards, log the decision in `SPEC.md` under the name of whoever made it. Never log an agent's choice as disarmyouwitha's.

## Match the testing to the change

disarmyouwitha does not want a full battery of tests for every trivial change.

- **Trivial changes**, such as editor buttons, labels, looks, docs, a level file, or taking something out: type-check, and run the one test file that covers it, if there is one. Then you are done.
- **Changes to movement, collision, depth or ink:** run the test files that cover them.
- **The whole suite** is for large changes across the game, or when disarmyouwitha asks for it.
