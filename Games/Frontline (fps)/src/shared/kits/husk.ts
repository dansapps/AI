import { KITS } from '../kit';

// Co-op husks shamble toward the gate and only turn to claw at defenders who block their way.
KITS.husk = {
  bot(sim, a, input, ctx) {
    if (ctx.target && ctx.distance < 7) return;
    ctx.setGoal({ ...sim.state.match.objective }); input.fire = false;
  },
};
