<img width="792" height="287" alt="image" src="https://github.com/user-attachments/assets/0b31cd5e-8107-48ce-b25b-681f7a461afb" />

https://github.com/quinn-kettle-qff/bell-state-workshop/commit/5383f27ca41b82f124712d147ff996db9b6dc373

IBM_QUANTUM_TOKEN=this-is-not-a-real-token-nice-try-but-keep-reading
IBM_QUANTUM_CHANNEL=ibm_quantum
QFF_WORKSHOP_SECRET=QFF{3nt4ngl3d_

@@ -0,0 +1,14 @@
import os
from dotenv import load_dotenv
from qiskit import QuantumCircuit
from qiskit_aer import AerSimulator

load_dotenv()  # IBM token lives in .env for the hardware run

qc = QuantumCircuit(2, 2)
qc.h(0)
qc.cx(0, 1)
qc.measure([0, 1], [0, 1])

counts = AerSimulator().run(qc, shots=1024).result().get_counts()
print(counts)   # ~50% '00', ~50% '11' -> entangled!


iteration=pi/4 (root(2^16/1) =201
2^16 cause it is 16 bit key and 1 combination we want

h=179
i=63
hex of 179 b3
hex of 63 3f 
