**1. The Context Integrity Check (Detects "Drift")**
	Use this when you suspect I have forgotten a file version or a rule from the start of the session.
	**Command:** [DIAGNOSTIC: CONTEXT AUDIT]
		* What I will do: I will scan my active memory and output a bulleted list of:
			- **Current BOM:** The files and versions I believe are active.
			- **Active Rules:** The specific constraints (e.g., "No compression") I am prioritizing.
			- **Drift Warning:** Any discrepancies between my current state and the "Golden Copy" rules.

**2. The Ambiguity Index (Detects "Confusion")**
	Use this when my answers start getting vague, generic, or hesitant.
	**Command:** [DIAGNOSTIC: AMBIGUITY SCAN]
		* What I will do: I will analyze your recent requests against my internal logic and report:
			- **Ambiguity Score (Low/Med/High):** How clear your instructions are to me.
			- **Conflict Detection:** Are there two rules fighting? (e.g., "Keep it short" vs. "High Fidelity").
			- **Missing Data:* What information am I "guessing" at right now?

**3. The Hallucination/Confidence Check (Detects "BS")**
	Use this immediately after I generate complex code or logic to force a self-critique.
	**Command:** [DIAGNOSTIC: VERIFY & CONFIDENCE]
		* What I will do: I will re-read my own output and perform a "Red Team" analysis:
			- **Confidence Score (0-100%):** My statistical confidence in the solution.
			- **Assumption List:** I will explicitly list every assumption I made that wasn't in your prompt.
			- **Risk Factors:** Potential failure points in the code I just wrote.

**4. The Token Economy Check (Detects "Session Bloat")**
	Use this to decide if it is time to abandon the session and start fresh.
	**Command:** [DIAGNOSTIC: SESSION LOAD]
		* What I will do: Since I cannot see the exact token counter, I will estimate the "semantic load":
			- **Conversation Depth:** How many turns deep are we?
			- **Context Clutter:** Is the history filled with old code versions (bloat) or clean instructions?
			- **Recommendation:** "Green (Continue)" or "Red (Restart Session)."
			
**Command:** [DIAGNOSTIC: CONTEXT AUDIT]
**Command:** [DIAGNOSTIC: AMBIGUITY SCAN]
**Command:** [DIAGNOSTIC: VERIFY & CONFIDENCE]
**Command:** [DIAGNOSTIC: SESSION LOAD]


