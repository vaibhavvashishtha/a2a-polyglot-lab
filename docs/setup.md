# Setup (Ubuntu lab VM or your own laptop)

You need Node 22, Python 3.10+, Java 17+ (21 recommended) and Maven. On Ubuntu:

```bash
sudo apt update && sudo apt install -y python3 python3-venv openjdk-21-jdk-headless maven git
# Node 22: already on the lab VM. Elsewhere: https://nodejs.org (LTS 22) or nvm.
```

Then, in the repo:

```bash
git config --global user.name "Your Name"
git config --global user.email "you@example.com"
npm ci                 # TypeScript panel: @a2a-js/sdk 1.3.0
npm run setup:py       # Python Plan Answer Agent: a2a-sdk 1.4.1 (+ LangChain for step 5)
npm run setup:java     # Java Supervisor Agent: a2a-java 1.5.1.Final (first build downloads ~60 MB)
npm run doctor         # ALL GOOD
```

Claude Code is not needed for the live steps. If you use it for the stretch: `npm run pin-sonnet`, then `claude` and `/status`.

## Keys

None are needed for steps 1 to 4 and 6. Step 5 (LangChain) uses OpenRouter only, through the environment:
on the lab VM, the OpenRouter key Claude Code already uses is picked up; elsewhere `export OPENROUTER_API_KEY=...`
in your shell. Never put a key in a file in this repo. Without a key, step 5 keeps the template sentence and says so.

LangSmith tracing (instructor demo, optional): `export LANGSMITH_TRACING=true LANGSMITH_API_KEY=...` in the shell
that runs the Plan Answer Agent.
