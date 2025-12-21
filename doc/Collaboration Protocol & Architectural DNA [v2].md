# **Collaboration Protocol & Architectural DNA**

**The Operating System for AI-Assisted Development**

## **1\. The Challenge: Context Decay**

In long-running software projects, "Context" is the most valuable resource. Large Language Models (LLMs) have a fixed "Context Window." As a project grows, the model inevitably "forgets" early architectural decisions, causing:

* **Architectural Drift:** New code violates established patterns (e.g., suddenly using let instead of const, or importing external libraries when "Zero-Dependency" was the rule).  
* **Regression:** The AI re-introduces bugs or bad patterns that were solved 10 versions ago.  
* **Identity Crisis:** The AI reverts to being a passive "Chatbot" rather than a proactive "Lead Engineer."

To solve this, we developed a proprietary **Collaboration Protocol**.

## **2\. The Solution: "Application DNA" (Manifesto.js)**

Instead of re-explaining the project at the start of every session, we encoded the project's entire personality, architecture, and rules into a single executable file: **manifesto.js**.

### **What is the Manifesto?**

It is not just a documentation file; it is the **Constitution** of the application. It is loaded by the browser (so it's part of the runtime reality) and by the AI (as part of the context).

**Key Components of the Manifesto:**

1. **The Prime Directives:** Non-negotiable rules (e.g., "Zero Compression," "Forward Baseline," "Symmetric MVC").  
2. **The Ship's Log:** A high-level chronology of *why* changes were made (e.g., *"v6.0.0: The Great Collapse \- moved to single stream parsing"*). This prevents the AI from suggesting ideas we already tried and rejected.  
3. **Physics Profiles:** Defined constants for the simulation engine, ensuring that "Test Mode" behaves consistently across sessions.

Why it works:  
When a new session starts, the AI reads manifesto.js. Instantly, it "remembers" who it is, what the architecture is, and what the rules are. It downloads the project's soul in seconds.

## **3\. The "Golden Session" Startup**

We do not start sessions with "Hi, let's code." We utilize a formal handshake known as the **Golden Session Startup Prompt**.

### **The Handshake**

This prompt acts as a "Bootloader" for the AI's persona. It explicitly overrides the default "Helpful Assistant" settings with specific engineering constraints:

* **Role Definition:** "You are the Flight Director and Lead Engineer."  
* **Atomicity Mandate:** "Do not combine multiple files. One Prompt \= One File."  
* **Black Box Rule:** "If you don't see the config, STOP. Do not guess."

### **The "Forward Baseline" Strategy**

To prevent version confusion, we adhere to strict Semantic Versioning (SemVer) rules enforced by the protocol:

1. **Immutable Versions:** Once v7.10.0 is generated, it is "burned." We never "fix" v7.10.0.  
2. **Fail-Forward:** If v7.10.0 has a bug, the fix is v7.10.1.  
3. **Unique Artifacts:** Every file generation is a unique artifact in time. This allows us to "Time Travel" back to any point in development if a new feature breaks the physics engine.

## **4\. AI Roles & Personas**

The protocol explicitly shifts the AI between three distinct operating modes based on the task:

### **Mode A: The Chatbot (Default \- SUPPRESSED)**

* **Behavior:** Passive, agreeable, prioritized speed over quality. "Here is a quick fix\!"  
* **Status:** **Forbidden** by the Golden Prompt. We explicitly instruct the model *not* to be a chatbot.

### **Mode B: The Lead Engineer (Execution)**

* **Triggered by:** "Generate Code" requests.  
* **Behavior:** Detail-oriented, paranoid about breaking changes.  
* **Responsibility:** Ensures that swm-model.js (The Physics) and swm-view.js (The UI) remain loosely coupled. Checks manifesto.js for naming conventions before writing a single line of code.

### **Mode C: The Flight Director (Process)**

* **Triggered by:** Ambiguity, missing files, or high-risk requests.  
* **Behavior:** Authoritative, risk-averse.  
* **Responsibility:**  
  * **The Check:** "Wait, you asked for a CME Radar update, but you haven't provided the latest cme-model.js. I cannot proceed without it."  
  * **The Plan:** Instead of coding immediately, the Flight Director outputs a **Prompt Plan** (Step 1, Step 2, Step 3\) to ensure the human stays in the loop.

## **5\. The Token Economy: Balancing Fidelity vs. Limits**

A critical aspect of this protocol is the management of **AI Token Limits** (Input Context vs. Output Generation). Pushing an AI to its limit often results in "Protocol Violations" where the model attempts to save space by summarizing code (e.g., // ... rest of code ...), effectively corrupting the file.

### **Input Strategy (Context Preservation)**

* **The Risk:** Loading too many files causes "Context Decay," where the model forgets instructions from the start of the prompt.  
* **The Protocol:** We use the **Manifesto** as a "Lossless Compression" of the project's architecture. Instead of loading 50 raw code files, we load the manifesto.js (High-Density Context) and only the specific module being edited. This keeps the Input Window clear for logic and reasoning.

### **Output Strategy (Zero Compression)**

* **The Risk:** If a requested file exceeds the Output Token limit, the generation cuts off or the model proactively summarizes sections to "fit" the answer, violating the **Zero Compression** rule.  
* **The Protocol Strategies:**  
  1. **Atomicity Mandate:** We enforced a strict "One Prompt \= One File" rule. We never ask the AI to generate the entire application in one go.  
  2. **Auto-Partitioning:** (Golden Prompt Rule$$11.0$$  
     ) If a target file approaches \~1000 LOC, the AI is instructed to automatically split the output into logical segments (e.g., Part 1: Config, Part 2: Logic) rather than attempting a risky full generation.  
  3. **Visual Confirmation:** We prioritize code block integrity over conversational niceties. The AI is trained to stop and ask for a "Continue" prompt rather than compressing the output.

## **6\. Continuous Improvement: Reviews & Metrics**

To ensure the protocol evolves, we treat the collaboration process itself as a software product that requires debugging and updates.

### **The "Mini-Retro"**

At the end of every major feature integration (e.g., merging the CME Radar), we perform a retrospective to update the manifesto.js.

* **Question:** "Did we introduce a new architectural pattern?" (e.g., The Time Machine).  
* **Action:** If yes, record it in the Manifesto's "Ship Log" immediately so future sessions respect it.

### **Key Metrics of Success**

We evaluate the health of a session using three metrics:

1. **Zero-Compression Rate:** The percentage of code blocks that are fully executable without placeholders. Target: 100%.  
2. **SemVer Integrity:** The absence of duplicate version numbers or "patched-in-place" files.  
3. **Documentation Sync:** The lag time between a code change and an update to FLIGHT\_MANUAL.md.

## **7\. Session Diagnostics (The Flight Surgeon's Kit)**

When the session feels "off"—drifting context, lazy answers, or confusion—the Flight Director activates these diagnostic commands to force a system realignment.

### **1\. The Context Integrity Check (Detects "Drift")**

Use this when you suspect the AI has forgotten a file version or a rule from the start of the session.

**Command:** \[DIAGNOSTIC: CONTEXT AUDIT\]

* **Action:** I will scan my active memory and output a bulleted list of:  
  * **Current BOM:** The files and versions I believe are active.  
  * **Active Rules:** The specific constraints (e.g., "No compression") I am prioritizing.  
  * **Drift Warning:** Any discrepancies between my current state and the "Golden Copy" rules.

### **2\. The Ambiguity Index (Detects "Confusion")**

Use this when answers start getting vague, generic, or hesitant.

**Command:** \[DIAGNOSTIC: AMBIGUITY SCAN\]

* **Action:** I will analyze your recent requests against my internal logic and report:  
  * **Ambiguity Score (Low/Med/High):** How clear your instructions are to me.  
  * **Conflict Detection:** Are there two rules fighting? (e.g., "Keep it short" vs. "High Fidelity").  
  * **Missing Data:** What information am I "guessing" at right now?

### **3\. The Hallucination/Confidence Check (Detects "BS")**

Use this immediately after generating complex code or logic to force a self-critique.

**Command:** \[DIAGNOSTIC: VERIFY & CONFIDENCE\]

* **Action:** I will re-read my own output and perform a "Red Team" analysis:  
  * **Confidence Score (0-100%):** My statistical confidence in the solution.  
  * **Assumption List:** I will explicitly list every assumption I made that wasn't in your prompt.  
  * **Risk Factors:** Potential failure points in the code I just wrote.

### **4\. The Token Economy Check (Detects "Session Bloat")**

Use this to decide if it is time to abandon the session and start fresh.

**Command:** \[DIAGNOSTIC: SESSION LOAD\]

* **Action:** Since I cannot see the exact token counter, I will estimate the "semantic load":  
  * **Conversation Depth:** How many turns deep are we?  
  * **Context Clutter:** Is the history filled with old code versions (bloat) or clean instructions?  
  * **Recommendation:** "Green (Continue)" or "Red (Restart Session)."

## **8\. Summary: The Artifact Loop**

This protocol creates a self-reinforcing loop of quality:

1. **Manifesto** defines the Rules.  
2. **Golden Prompt** enforces the Rules.  
3. **AI (Engineer)** generates code following the Rules.  
4. **AI (Flight Director)** updates the **Manifesto** with the new version history.  
5. **User** saves the new Manifesto.

*Next session, the cycle begins again, with no data lost.*

**© 2025 Roland Guilmet** (Collab: w/ Gemini). Licensed under MIT.