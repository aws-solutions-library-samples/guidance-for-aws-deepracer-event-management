import * as d3 from 'd3';
// Adds .transition() to d3 selections. d3 7.9.1+ is marked side-effect free, so without
// this import the bundler drops it and every overlay animation throws.
import 'd3-transition';

export function LowerThirdRacerAndLapInfoIn() {
  return d3
    .select('#lower-third-racer-and-lap-info')
    .transition()
    .ease(d3.easeExpInOut)
    .duration(1000)
    .style('left', '20px');
}

export function LowerThirdRacerAndLapInfoOut() {
  return (
    d3
      .select('#lower-third-racer-and-lap-info')
      .transition()
      .ease(d3.easeExpInOut)
      // .delay(1000)
      // .ease(d3.easeLinear)
      .duration(1000)
      .style('left', '-1200px')
  );
}

export function LeaderboardFadeIn() {
  return (
    d3
      .select('#leaderboard')
      .transition()
      .ease(d3.easeExpInOut)
      // .delay(1000)
      // .ease(d3.easeLinear)
      .duration(1000)
      .style('opacity', 1)
  );
}

export function LeaderboardFadeOut() {
  return (
    d3
      .select('#leaderboard')
      .transition()
      .ease(d3.easeExpInOut)
      // .delay(1000)
      // .ease(d3.easeLinear)
      .duration(1000)
      .style('opacity', 0)
  );
}
