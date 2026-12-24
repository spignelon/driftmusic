# From research to rules

Which finding each rule comes from, and where it lives in the code. Full citations are in
[REFERENCES.md](../REFERENCES.md). "Our choice" marks numbers that no source gave.

## Melody (`src/engine/melody.js`)

| Finding | Source | Rule |
|---|---|---|
| A melody note is likely when it is near the centre of the range, near the last note, and common in the key; the three multiply | Temperley 2008; 2007, ch. 4 | `pickNote`, with the published variances 29.0 and 7.2 |
| How often each scale degree occurs in 6,217 European folk songs | Temperley 2007, fig. 4.7 | `PROFILE`. Dorian uses the minor values; lydian and mixolydian the major ones (our choice) |
| Small steps tend to carry on in the same direction | Temperley 2008, discussion | Bonus of 0.5 (our choice) |
| 1/f noise sounds more musical than white or brown noise | Voss and Clarke 1978 | The outline of each motif, `random.js` |

## Form and harmony (`composer.js`, `theory.js`)

| Finding | Source | Rule |
|---|---|---|
| Adding repeats to unfamiliar pieces made listeners rate them as more enjoyable, more interesting and more likely to be by a person; too much exposure lowers liking again | Margulis 2013 | A movement's theme returns in about one section in five, never within two sections, newly accompanied |
| Markov chains of low order wander; grammars suit hierarchy | Fernández and Vico 2013 | `grammar.js` plans whole sections |
| V7–I is a clearer ending than V–I in major; ii and IV lead to it well | Temperley 2007, ch. 7 | About 60% of sections close with ii or IV, V7, I |
| The five nearest keys to a major and to a minor key | Temperley 2007, ch. 7 | `nearKey` |
| A surprise pleases most when the setting is predictable | Cheung et al. 2019 (abstract) | A borrowed chord in a settled lofi loop |

## Expression (`expression.js`)

The KTH overview describes its rules in words, so the amounts are our choice.

| Finding | Source | Rule |
|---|---|---|
| Phrases speed up and grow, then slow down and fade, at several levels at once | Friberg, Bresin and Sundberg 2006 | `tempoAt`, `shape` over 4 and 8 bars |
| A final slowing-down follows the way a runner stops | same | `tempoAt` at the end of a movement |
| Higher notes, notes far from the chord on the circle of fifths, and chords far from the key are stressed | same | `shape`, `charge` |
| A tiny break after a melodic fragment and between repeated notes | same | `punctuate` |
| Timing noise has a slow 1/f part and a small random part | same | `timedBar` in `composer.js` |
| Changing the tempo of single notes sounds wrong once there is an accompaniment | same | Duration contrast was left out; tempo changes apply to all parts together |
| Music with much syncopation keeps strict time; steady left-hand patterns leave room for rubato | Temperley 2007, ch. 10 | Tempo amount per style: most in Nocturne, none in lofi and jazz |

## Timing (`feel.js`)

| Finding | Source | Rule |
|---|---|---|
| Jazz drummers' swing ratio falls with tempo from about 3:1 to nearly 1:1; soloists stay under 2:1, land late on the beat and meet the drummer on the off-beat | Friberg and Sundström 2002, figs. 1, 5, 6, 7 | `jazzFeel`. Lines were fitted to points read from the figures |
| Downbeat delays are a key part of swing | Nelias et al. 2022 | Same |
| J Dilla: early snare, late off-beat kicks, late bass, dragged sixteenths | Kinnunen 2026, figs. 4, 8, 9, 10 | `lofiFeel`. Positions measured from figures 9 and 10. The text and figure 9 disagree on which sixteenth is latest; the figure is followed |
| These offsets are deliberate, repeat exactly, and differ from song to song | Cerny 2019 | Drawn once per track |
| A pianist's melody runs about 20 ms ahead | Friberg, Bresin and Sundberg 2006 | `LEAD` |
| Waltz beats are short, long, in between | Bengtsson and Gabrielsson, cited in the KTH overview | `waltzFeel` (amounts our choice) |

## Accompaniment (`comping.js`)

| Finding | Source | Rule |
|---|---|---|
| Medium syncopation gives the most pleasure | Witek et al. 2014 | `rhythm`, scored with Longuet-Higgins and Lee's weights |
| Voicings built down from the top note in order of importance; fourths; register against or with the soloist | Dias, Guedes and Marques 2014 | `stack`, `fourths`, `bar` |
| Players add ninths, leave out fifths and roots, and re-space chords | Chen et al. 2020 | `space` |
| Close intervals low down blur together | Huron 2001, cited in Temperley 2007 | `roomy` |
| Bass plays the root on about two thirds of chord changes | Riley and Dixon 2023 | `bassBar` |
| On average 29% of the bars of a jazz melody fit its main clave direction, against 16% in ragtime | Odekerken, Volk and Koops 2017 | `claveMotif` in `grammar.js` |
| Muffled keys, dry drums, layers added and removed | Neal 2022 | `styles/lofi.js` |

## Piano sound (`player.js`)

| Finding | Source | Rule |
|---|---|---|
| With the pedal down, strings ring along through the bridge; one shared filter with many resonances imitates this | Bank et al. 2003 | `sympathetic`, added to the reverb filter so that it costs nothing extra |
| The harder the hammer strikes, the brighter the tone | Bank et al. 2003 | A treble filter fills the gaps between the recorded strengths, with a slope measured on our own recordings (about 14 dB) |

Beating and two-stage decay are already in the recordings, so they are not modelled.
