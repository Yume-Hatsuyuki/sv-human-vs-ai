# Sequenced battle presentation

The Arena state is authoritative. Incoming accepted states immediately update `game`, clock and polling. A separate visual queue consumes accepted sequence intervals, public action logs and validated public board snapshots when provided. Hidden hand data in public snapshots is never read. Only the final authoritative state supplies the actual hand.

For a confirmed attack: anticipation → edge collision → authoritative settlement → recoil or leave. Card play/reveal, evolution, entry/exit, position shifts and damage feedback use the same scene. Unchanged DOM nodes are reconciled rather than replacing the entire board. The final reconciliation always uses the newest accepted state. Old visual indices cannot submit operations; click Skip or press Escape to synchronize immediately. The real countdown is never paused or extended.

Public live spectate availability varies. Missing intermediate frames are not synthesized: actions with identifiable actors/targets animate in order, and actual numeric settlement occurs only at the next known snapshot. Multiple logs with one sequence share that boundary. Ambiguous duplicate actors/targets are not guessed. Audio events are enqueued at corresponding action boundaries when matched; unresolved/death events remain at packet settlement. No local rule simulation.

When the document is hidden, animations are skipped. Reduced-motion settings bypass the sequencer. Optional spectate wait is bounded at 1500ms. No server, resource, README or match legality changes.

Explicit in-game motion settings override system reduced-motion for the battle FX layer; default follows system preference. Only explicit Skip, Escape, or navigation cancels a playing scene, not stale card clicks. Settings exposes a local, credential-free diagnostic trace. Confirmed snapshots without logs retain visible settlement feedback.

Explicit evolution actions now update the presentation card's evolution flags before the next action (including another action sharing the same sequence). This intermediate appearance is not an authoritative state: attack/defense, HP, resources and other effects remain unchanged until a real settlement snapshot arrives. Structured Evolve/SuperEvolve and Japanese active/passive descriptions are recognized. The log order remains intact: an actual attack before evolution is not rearranged based solely on the final snapshot. Without an evolution event or reliable action boundary, timing cannot be recovered exactly.

Attack readiness distinguishes inherent leader-capable attacks from rush-only attacks. With an enemy Ward and at least one legal follower attack, an established follower (explicitly not played this turn) or one with Storm keeps blue readiness; a newly entered rush-only follower remains yellow. This is visual only: legalActions still controls all targeting and submission. Missing entry flags are not guessed.
