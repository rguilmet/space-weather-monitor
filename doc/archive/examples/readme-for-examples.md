Ths folder contains examples of the last two series of prompts I ran. I tried to capture relevant context for the prompts, 
and note when regressions occured. This sometimes required provinding reference files for supporting the prompts. I always
tried to maintain that every file inthe AIcontext was uniquely identifiable. So adding REFERENCE-... to the start of an 
artifact meant the AIhad a clear starting point and woulld not halluncinate the starting file. And with every ingested file
having a name and a version, could point the AI to the correct starting artfact.

Interrupting prompts can be dangerous, as the AI will regress the context, assuming to invalidate the starting context, rather
than the prompt that started it. Always had a regression after a prompt interruption. Tried to avoid it and let the AI finish
even if I new it was bad.Ijust made sure the AI wasclear we regressed.

Patch in place and version reuse wasalways an issue if a prompt was interrupted. AI would skip protocol and start patching.

Anyway these are just examples of the prompts, and have been simplified duringthe collaboration. Always generate the prompt 
series in a single response! This ensures there is no context drift.The AI knows everything at the prompt that generates the 
series, but adter two or three prompts, the context drifts, soit really can't generate the same actions prompt later on.