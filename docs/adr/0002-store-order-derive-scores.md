# Store order and Comparisons; derive Scores

We store each user's order within each Bucket plus every Comparison answer. We never store a Score as the source of truth. Scores are a pure function of the order (see the scoring section of `docs/spec.md`), so they change when other Anime are placed, just as in Beli. The formula can be retuned without migrating data. The Comparison history is what later features (Prune my rankings, analytics, polarization graphs) are built on, so it has to be captured from day one even though v1 barely reads it.

## Consequences

- Manual drag-and-drop reordering is deliberately absent. It would produce an order that no Comparison supports. The only way to change a position is Re-rank.
- Finishing a Placement saves the Ranked Anime and its Comparisons together, in one database function that any client (web now, iPhone later) calls. Clients never write positions directly.
