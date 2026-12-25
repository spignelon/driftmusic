# Sources, and what we took from them

Everything read or looked at while building Drift Music.

- **Took:** the idea or number used, and the file in `src/engine/` that uses it.
- **Read:** full, main text (without notes and reference lists), parts, or abstract only.
- **Our choice** marks an amount that no source gave and that we set ourselves.

Papers and books are listed, not included: several are under copyright.

## Melody and harmony

**D. Temperley. *Music and Probability*. MIT Press, 2007.** [doi](https://doi.org/10.7551/mitpress/4807.001.0001). Read: main text.
- Took: how often each step of the scale is sung in 6,217 European folk songs (fig. 4.7). `melody.js`
- Took: the five nearest keys to a major and a minor key (ch. 7), for key changes. `theory.js`
- Took: the seventh makes a cadence clearer, and ii and IV lead to it well (ch. 7), so most sections end that way. `composer.js`
- Took: steady left-hand patterns leave room for free tempo, syncopated music does not (ch. 10), so nocturnes bend most and lofi not at all. `expression.js`

**D. Temperley. A probabilistic model of melody perception. *Cognitive Science* 32(2), 2008.** [doi](https://doi.org/10.1080/03640210701864089). Read: main text.
- Took: range × closeness × key, with variances 29.0 and 7.2, as the core of note choice. `melody.js`
- Took: small steps tend to carry on the same way. The strength is our choice. `melody.js`

**D. Temperley. [A probabilistic model of melody perception](https://archives.ismir.net/ismir2006/paper/000030.pdf). ISMIR, 2006.** Read: full.
- Took: the first version of the melody rule.

**V. K. M. Cheung et al. Uncertainty and surprise jointly predict musical pleasure. *Current Biology* 29(23), 2019.** [doi](https://doi.org/10.1016/j.cub.2019.09.067). Read: abstract.
- Took: a surprise pleases most in a predictable setting, so a settled lofi loop sometimes borrows a chord. `styles/lofi.js`

**T.-P. Chen et al. [Chord jazzification](https://program.ismir2020.net/static/final_papers/90.pdf). ISMIR, 2020.** Read: parts.
- Took: players add ninths, drop roots and fifths, and re-space chords. `comping.js`

## Repetition and form

**E. H. Margulis. *On Repeat: How Music Plays the Mind*. Oxford University Press, 2013.** [doi](https://doi.org/10.1093/acprof:oso/9780199990825.001.0001). Read: main text.
- Took: adding repeats to unfamiliar pieces made listeners like them more and think them more human, but too much exposure wears off. Themes therefore return in about one section in five (our choice). `composer.js`

**J. D. Fernández, F. Vico. AI methods in algorithmic composition. *JAIR* 48, 2013.** [doi](https://doi.org/10.1613/jair.3908). Read: parts.
- Took: simple Markov chains wander and grammars suit hierarchy, so whole sections are planned. `grammar.js`

**K. Bhandari, S. Colton. [Motifs, phrases, and beyond](https://arxiv.org/abs/2403.07995). 2024.** Read: most.
- Took: endless repetition and constant change are both dull, so hooks return varied. `styles/lofi.js`

## Playing like a person

**A. Friberg, R. Bresin, J. Sundberg. Overview of the KTH rule system for musical performance. *Advances in Cognitive Psychology* 2(2), 2006.** [doi](https://doi.org/10.2478/v10053-008-0052-x), and the [KTH web pages](https://www.speech.kth.se/music/performance/performance_rules.html). Read: main text.
- Took: phrases that speed up and slow down at two levels, a final slowing like a runner stopping, louder high and tense notes, tiny breaks between fragments. The paper gives words, so the amounts are our choice. `expression.js`
- Took: a melody about 20 ms ahead of the accompaniment, and waltz beats that are short, long, in between (after Bengtsson and Gabrielsson; amounts our choice). `feel.js`
- Took: timing noise made of slow 1/f drift and a small random part. `composer.js`
- Left out: stretching single notes, which they found unmusical once there is an accompaniment.

**G. Widmer, W. Goebl. Computational models of expressive music performance. *JNMR* 33(3), 2004.** [doi](https://doi.org/10.1080/0929821042000317804). Read: parts.
- Background on expressive timing.

## Swing and groove

**A. Friberg, A. Sundström. Swing ratios and ensemble timing in jazz performance. *Music Perception* 19(3), 2002.** [doi](https://doi.org/10.1525/mp.2002.19.3.333). Read: main text.
- Took: drummers swing about 3:1 when slow and nearly evenly when fast; soloists stay under 2:1, land late on the beat and meet the drummer on the off-beat. We fitted lines to points read from the figures. `feel.js`

**C. Nelias et al. Downbeat delays are a key component of swing in jazz. *Communications Physics* 5, 2022.** [doi](https://doi.org/10.1038/s42005-022-00995-z). Read: introduction, results, discussion.
- Took: confirmation that delayed downbeats matter, and random timing does not make swing. `feel.js`

**T. Kinnunen. *J Dillan mikrorytmiikan analyysi kolmessa kappaleessa*. Bachelor's thesis (in Finnish), Metropolia UAS, 2026.** On [Theseus](https://www.theseus.fi/). Read: full.
- Took: J Dilla's early snare, late kicks, late bass and dragged sixteenths, measured from figures 9 and 10. The text and figure 9 disagree on which sixteenth is latest; we follow the figure. `feel.js`

**B. R. Cerny. *Groove Science: The "Dilla Feel"*. Honours thesis, Wesleyan University, 2019.** [doi](https://doi.org/10.14418/wes01.1.1568). Read: main text.
- Took: these offsets are deliberate, repeat exactly and differ from song to song, so each lofi track draws its own once. `feel.js`

**M. A. G. Witek et al. Syncopation, body-movement and pleasure in groove music. *PLOS ONE* 9(4), 2014.** [doi](https://doi.org/10.1371/journal.pone.0094446). Read: main text.
- Took: medium syncopation pleases most, so rhythms that are too plain or too busy are rejected. `comping.js`

**D. Odekerken, A. Volk, H. V. Koops. [Rhythmic patterns in ragtime and jazz](https://hdl.handle.net/1874/354841). FMA, 2017.** Read: full.
- Took: on average 29% of the bars of a jazz melody fit its main clave direction, so about that share use a clave. `grammar.js`

## Accompaniment and lofi

**R. Dias, C. Guedes, T. Marques. A computer-mediated interface for jazz piano comping. ICMC|SMC, 2014.** Read: full.
- Took: chords built down from the top note in order of importance, chords in fourths, and a register that answers the soloist. `comping.js`

**D. R. Abrams. [*Rhythmic Complexity in Jazz*](https://dougabramsmusic.com/pdfs/Dissertation%204_2_25%20pdf.pdf). Doctoral dissertation, 2023, revised version.** Read: comping section.
- Took: real accompaniment follows the soloist more than a fixed pattern does, so ours thins out under a busy tune. `comping.js`

**X. Riley, S. Dixon. [FiloBass](https://arxiv.org/abs/2311.02023). ISMIR, 2023.** Read: relevant section.
- Took: bass players choose the root on about two thirds of chord changes. `comping.js`

**A. S. Neal. Lo-fi today. *Organised Sound* 27(1), 2022.** [doi](https://doi.org/10.1017/s1355771822000188). Read: parts.
- Took: muffled keys, dry drums, and layers that come and go. `styles/lofi.js`

**Splice. [Lo-fi chord progressions](https://splice.com/blog/lo-fi-chord-progressions/).** Web article. Read: full.
- Background on lofi harmony.

## Piano sound

**B. Bank et al. Physically informed signal processing methods for piano sound synthesis. *EURASIP JASP* 2003(10).** [doi](https://doi.org/10.1155/S1110865703304093). Read: main text.
- Took: one shared filter with many resonances imitates the strings that ring along with the pedal down. `player.js`
- Took: harder strikes sound brighter. The slope, about 14 dB, was measured on our own recordings. `player.js`
- Not needed: modelled beating and decay, which real recordings already have.

## Birdsong

The birds are calculated, not recorded: loose imitations of seven garden birds. All exact pitches, lengths and loudnesses are our choice, kept near what these sources describe. `birds.js`

**F. Simpson. Sonograms of the [blackbird](https://fssbirding.org.uk/blackbirdsonogram.htm), [chaffinch](https://fssbirding.org.uk/chaffinchsonogram.htm), [song thrush](https://fssbirding.org.uk/songthrushsonogram.htm) and [robin](https://fssbirding.org.uk/robinsonogram.htm).** Web pages. Read: the text beside the sonograms.
- Took: a chaffinch sings two or three trills and a flourish in 2 to 3 seconds, and the same song several times before the next.
- Took: a song thrush says each motif two to four times, a robin alternates high and low, and a blackbird follows fluting notes with a high twitter.

**E. Nemeth et al. Bird song and anthropogenic noise: vocal constraints may explain why birds sing higher-frequency songs in cities. *Proc. R. Soc. B* 280, 2013.** [doi](https://doi.org/10.1098/rspb.2012.2798). Read: parts.
- Took: a blackbird sings its higher notes louder.

**N. Kalb et al. Analyzing the acoustic parameters of bird vocalizations and their perceived pleasantness by humans. *Frontiers in Bird Science* 5, 2026.** [doi](https://doi.org/10.3389/fbirs.2026.1794594). Read: selected passages.
- Took: higher, narrower and moderately loud calls are rated more pleasant, so no low calls such as doves.

**Y. Sanz Perl et al. Reconstruction of physiological instructions from Zebra finch song. *Physical Review E* 84, 2011.** [doi](https://doi.org/10.1103/PhysRevE.84.051909). Read: selected passages.
- Took: a little noise in the muscles' control made a synthetic song sound better, so every whistle wavers slightly.

**Terrade et al. [Nonlinear phenomena make animal calls alarming for human listeners](https://doaj.org/article/0b8ae3b0b6744ec2a35ea91b005cbafb). 2025.** Read: a search summary only.
- Background for leaving out rough, buzzing notes.

## Looked at, nothing taken directly

- G. Madison, G. Schiölde. [Repeated listening increases the liking for music regardless of its complexity](https://pmc.ncbi.nlm.nih.gov/articles/PMC5374342). 2017.
- M. Touizrar, A. L. Knoll, K. Siedenburg. [Repetition and aesthetic judgment in post-tonal music](https://pmc.ncbi.nlm.nih.gov/articles/PMC8215669). 2021.
- A. Hofmann, B. C. Wesolowski, W. Goebl. [The tight-interlocked rhythm section](https://pmc.ncbi.nlm.nih.gov/articles/PMC5706983). 2017.
- C. McCall. [*Lo-Fi Recording: A Historical Exploration of the Sound and Genre*](https://jewlscholar.mtsu.edu/bitstreams/d8e82ef1-a525-4975-901a-76a81a00f187/download). Honours thesis, MTSU, 2024.

## Well-known ideas, used without reading the originals

- 1/f noise in music: R. F. Voss, J. Clarke, 1978. [doi](https://doi.org/10.1121/1.381721). `random.js`
- Euclidean rhythms: G. T. Toussaint, Bridges, 2005. `grammar.js`
- Weights for scoring syncopation: H. C. Longuet-Higgins, C. S. Lee, 1984. [doi](https://doi.org/10.2307/40285271). `comping.js`
- Close intervals low down blur together: D. Huron, *Tone and Voice*, 2001. [doi](https://doi.org/10.1525/mp.2001.19.1.1). `comping.js`
- Tape loops whose lengths never line up: Brian Eno, for the ambient style. `composer.js`

## Recordings

Every instrument, its author and its licence are in [public/CREDITS.md](public/CREDITS.md).
