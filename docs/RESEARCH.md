# What the composer is based on

Published work that shaped the rules, how much of each was read, and where it is used. Numbers not given by a
source were chosen by hand and tuned by measurement and listening.

| Source | Finding used | Read | Where |
|---|---|---|---|
| D. Temperley, [A Probabilistic Model of Melody Perception](https://archives.ismir.net/ismir2006/paper/000030.pdf), ISMIR 2006 | A melody note is likely when it is near the centre of the range, near the last note and stable in the key; the three probabilities multiply. Over half of intervals are two semitones or less. The paper read gives no variances, so ours (29 and 7.2) are our own setting | Full | `melody.js` |
| J. D. Fernández and F. Vico, [AI Methods in Algorithmic Composition](https://arxiv.org/abs/1402.0585), JAIR 2013 | Low-order Markov chains wander; high-order ones copy their source; grammars suit hierarchy; 1/f noise sounds more musical than other randomness | Parts | `grammar.js`, `random.js` |
| K. Bhandari and S. Colton, [review of motifs and structure](https://arxiv.org/html/2403.07995v1), 2024 | Endless repetition and constant variation are both monotonous | Most | Hooks that return varied, `styles/lofi.js` |
| M. Witek et al., [Syncopation, Body-Movement and Pleasure in Groove Music](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0094446), PLOS ONE 2014 | Medium syncopation is liked best | Main text; the index weights used here are Longuet-Higgins and Lee's | `comping.js` |
| D. Abrams, [Rhythmic Complexity in Jazz](https://dougabramsmusic.com/) (dissertation) | Real accompaniment sits between a fixed repeating rhythm and a random one in how it follows the soloist | Comping section | `comping.js` |
| T.-P. Chen et al., [Chord Jazzification](https://program.ismir2020.net/static/final_papers/90.pdf), ISMIR 2020 | Players add sevenths and ninths, leave out fifths and roots, and re-space chords | Parts | Chord voicings, `comping.js` |
| X. Riley and S. Dixon, [FiloBass](https://arxiv.org/abs/2311.02023), ISMIR 2023 | Bass lines play the root on about two thirds of chord changes, with fills and approach notes | Relevant section | `bassBar` in `comping.js` |
| C. Nelias et al., [Downbeat delays are a key component of swing](https://www.nature.com/articles/s42005-022-00995-z), 2022 | Soloists delay on-beat notes by about 9% of a beat while off-beats stay with the band | Introduction, results, discussion | Timing in `composer.js` |
| KTH, [music performance rules](https://www.speech.kth.se/music/performance/) | Phrases speed up then slow down, with matching loudness | Web pages | `ARCH` in `composer.js` |
| V. Cheung et al., [Uncertainty and Surprise Jointly Predict Musical Pleasure](https://pubmed.ncbi.nlm.nih.gov/31708393/), 2019 | A surprise pleases most in a predictable setting | Abstract | Borrowed chords, `styles/lofi.js` |
| A. S. Neal, [Lo-fi Today](https://doi.org/10.1017/s1355771822000188), Organised Sound 2022 | Muffled keys, dry drums and bass, structure by adding and removing layers | Part | `styles/lofi.js` |

## Looked for but not read

The drum "feel" values are our own, since the timing theses could not be opened.

- A. Friberg and A. Sundström, Swing Ratios and Ensemble Timing in Jazz Performance, 2002, [doi](https://doi.org/10.1525/mp.2002.19.3.333) (only a web summary read)
- A. Friberg, R. Bresin and J. Sundberg, Overview of the KTH rule system, 2006, [doi](https://doi.org/10.2478/v10053-008-0052-x)
- B. Bank, F. Avanzini and G. Borin, Physically Informed Signal Processing Methods for Piano Sound Synthesis, 2003, [doi](https://doi.org/10.1155/S1110865703304093)
- Cerny, Groove Science: the "Dilla Feel", [doi](https://doi.org/10.14418/wes01.1.1568)
- T. Kinnunen, thesis on J Dilla's microrhythm (Finnish, Theseus)
- R. Dias, C. Guedes and T. Marques, A computer-mediated interface for jazz piano comping, 2014
- D. Odekerken, A. Volk and H. V. Koops, Rhythmic Patterns in Ragtime and Jazz, 2017
