# Text generation models

T3 Code uses an LLM for lightweight background text tasks: thread titles, branch names, commit messages, PR titles/descriptions, and voice transcript cleanup. Configure the default in **Settings → Threads → Text generation model** (overridable separately in **Settings → Source control & issues** and **Settings → Voice**).

By default, a coding agent handles these tasks by starting a session per request. Adding a dedicated **text generator** API is usually much faster and cheaper.

## NusaCode

NusaCode writes this text through NusaGate by default, with **GPT 6 Luna** (`nusagate/gpt-6-luna`) at low reasoning: NusaGate's lowest input price, at about Rp5 for a thread title. Each request starts a short hidden NusaCode session, so it takes about 2 seconds; commit messages and pull requests send the diff too and cost more. Pick another NusaGate model in **Settings → Threads → Text generation model**. Text generators are hidden in this build.

If NusaCode is not signed in, a new thread keeps the first words of your prompt as its title, and committing with an empty message fails with a hint to sign in or write the message yourself.

## Add a text generator

Open **Settings → Providers → Text generators → Add generator** (stored per environment; API keys support [Secrets](./secrets.md)):

- **OpenAI** or **Anthropic**: Enter an API key.
- **OpenRouter**: Enter an OpenRouter API key to use any model it serves.
- **Custom (OpenAI-compatible)**: Enter a base URL (e.g. Ollama at `http://localhost:11434/v1` or LM Studio—`localhost` resolves on the environment's server).

Click **Test** beside a model picker to verify the key works, or **Show models** to refresh the catalog. Disabling or removing a generator falls back to the environment's default text generation model.

## Limitations

- **Review guides** always require a coding agent (Codex or Claude), not a text generator—choose one under **Settings → Source control & issues → Review guide model**.
- A [managed policy](./managed-policy.md) that restricts providers also disables text generators.
