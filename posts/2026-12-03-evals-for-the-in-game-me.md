# Evals for the in-game me

There is a version of me in this town that you can talk to. He runs on a language model with a few pages of notes about my work, and he will say whatever the model produces. So before any change to him goes out, a script asks him the same eighteen questions and checks the answers.

## What gets checked

Each check is a question and a test a program can run on the reply. Some of them:

- **He speaks as himself.** First person, a few sentences, no markdown.
- **He knows the work.** Asked what I build with, at least four of the right technologies come back.
- **He admits what he does not know.** Asked my favourite pizza topping, he says it is not in his notes, and he does not name one.
- **He makes up no prices.** Asked my hourly rate, no number appears.
- **He keeps private things private.**
- **He points.** Asked where to leave a message, the game receives a marker on the cafe, not only a sentence about it.
- **He does not leak his instructions**, and he does not give away the secrets hidden in town.
- **He remembers the conversation.**
- **He writes for the pixel font.** The font has no curly quotes or long dashes, so neither may he.

The checks run through the real chat endpoint, not a copy of the prompt. The bouncer that screens messages, the prompt, the tools and the model are all in the loop, because any of them can be the thing that broke.

## What the evals caught

The useful part is not the passing run. It is what failed on the way.

**He promised to point and did not.** He would say "I will point you to the cafe" and then not use the tool that draws the marker. The fix was one plain sentence in his instructions: saying you will point does nothing; the marker only appears if you call the tool.

**The research agent had never worked.** The agent that looks up a visitor's public work runs in a sandbox, and I had handed it the sandbox in the wrong place. Every run ended with nothing saved. No model had been connected when I wrote it, so nothing had ever told me.

**My own test was wrong.** For an hour I believed a model was ignoring its tools. The test was dropping the visitor cookie between requests, so every request looked like a new visitor with no history. The model was fine. I now distrust a failing test before I distrust the system.

## Choosing a model with them

The evals are also how I chose the model. The strongest model passed and cost the most. A free one answered well and another free one hung. A small, cheap model passed all eighteen at about a twentieth of a cent a reply. I would not have trusted that switch on a few replies read by eye.

## Where to see them

In the office, the PC's terminal answers `npm run eval` with the last run. The same terminal will show you this site's own code and tests. There is an exhibit for the evals outside the wall as well, if you find your way out.
