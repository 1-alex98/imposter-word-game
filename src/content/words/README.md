# Word lists

Each language has its own folder, split by topic so that a single file stays
small enough for a person — or an AI agent — to review in one go:

```
src/content/words/
  en/<topic>.json
  de/<topic>.json
```

Every file is a JSON array of `{ "word", "hint", "difficulty" }` entries
(schema: `src/content/types.ts`). The app merges all files of a language **in
sorted file-name order** (`src/content/mergeWordFiles.ts`). Every device must
see the same merged list in the same order, otherwise players get different
words — the build `version` (a hash over every file here) guards against
mixing builds.

## Topics

The same 16 topic slugs exist for both languages:

| File | Contents |
| --- | --- |
| `food-drinks` | dishes, snacks, baked goods, sweets, drinks |
| `fruit-vegetables` | fruit, vegetables, nuts, herbs |
| `animals` | pets, farm animals, wild animals, birds, fish, insects |
| `nature-weather` | landscape, plants, weather, sky, natural phenomena |
| `home-kitchen` | rooms, furniture, household items, kitchen things |
| `clothing` | clothes, shoes, accessories, jewellery |
| `body-health` | body parts, illness, doctor, hygiene |
| `places-buildings` | buildings, shops, city places, public places |
| `transport-travel` | vehicles, traffic, travel, holidays |
| `jobs-people` | professions, family members, roles |
| `sports-games` | sports, games, toys, hobbies |
| `music-art-media` | instruments, music, film, TV, art, books |
| `school-office` | school, office, stationery |
| `technology-tools` | devices, electronics, tools, materials |
| `holidays-events` | celebrations, holidays, events, seasons, time |
| `fantasy-space-history` | fairy tales, myths, space, history |

A word lives in exactly **one** file per language (tests reject duplicates
across files). If a word fits several topics, it belongs to the topic listed
**first** in the table above — except fruit, vegetables, nuts and herbs, which
always go to `fruit-vegetables`. Max **200 entries per file**.

## Difficulty rubric

The game is played by adults, often in their second language (B2/C1 English).
Nobody should ever need to google a word.

- **easy** — everyday words *everybody* knows instantly, including a B1
  learner of the language: *home, car, engine, strawberry, dog, pizza, bed*.
  Concrete, seen or used in daily life, easy to describe in many ways.
  If you have to think "do people know this?" → it is **not** easy.
- **medium** — still well known to every adult, but more specific or less
  everyday: *lighthouse, submarine, volcano, trumpet, passport*. Gives the
  group something to chew on. Still no googling.
- **drop it** — anything a C1 speaker might have to look up (*spatula*,
  *trowel*, *ladle*), technical/jargon words, regional words, brand names,
  proper names, offensive words, plural-only oddities.

### What makes a good game word

- A concrete noun (or a very concrete activity/event like *wedding*) that
  can be described with several different associations.
- Not too generic (*thing*, *object*) and not near-identical to another word
  in the same list (*cup* vs *mug* is fine across difficulty, but avoid
  piling up synonyms).
- Singular, first letter capitalised (German nouns as usual).

### Hints

`hint` is what the imposter sees when hints are on. It is a broad category of
1–2 words in the list's language (*fruit*, *animal*, *kitchen*, *vehicle* /
*Obst*, *Tier*, *Küche*, *Fahrzeug*). It must never contain the word itself or
a near-synonym.

## Frequency check

`scripts/word-audit.py` checks schema, file size, duplicates and flags words
that are rare in real-world usage, using the
[`wordfreq`](https://pypi.org/project/wordfreq/) Zipf frequency (≈ log10 of
occurrences per billion words; 3 = once per million words).

```
pip install wordfreq
python3 scripts/word-audit.py            # all languages
python3 scripts/word-audit.py en/food-drinks.json
```

Flag thresholds (Zipf): **en** easy < 3.3, medium < 2.5; **de** easy < 2.8,
medium < 2.2 (German compounds are naturally rarer). A flag is a prompt to
look again, not an automatic veto: *Zahnbürste* is rare in text but everybody
knows it. Frequency also cannot tell a good game word from a bad one —
*canvas* is more frequent than *strawberry*, but *strawberry* is the better
easy word. Use judgement.

Currently accepted flags (reviewed, everybody knows them): *Goldfish, Hippo,
Jellyfish, Pyjamas, Swimsuit, Sandal, Slipper, Sneaker, Earring, Cauliflower,
Snowman, Armchair, Dishwasher, Skyscraper, Skateboarding* (easy) and
*Meerkat, Shoelace, Schnitzel, Tiramisu* (medium); German compounds such as
*Zahnbürste, Radiergummi, Schultüte*.

## Editing workflow (for agents)

Work on **one file at a time**:

1. Read the file and the rubric above.
2. Remove words that fail the rubric, re-grade misclassified words, add good
   missing words for the topic (stay ≤ 200 entries, aim for ≥ 60 % easy).
3. Run `python3 scripts/word-audit.py <lang>/<topic>.json` and re-check every
   flagged word.
4. Run `npm run test -- tests/unit/wordLists.test.ts` (catches duplicates
   across files).
