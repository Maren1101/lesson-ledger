## Entagled footprints (not solved)
<img width="792" height="287" alt="image" src="https://github.com/user-attachments/assets/0b31cd5e-8107-48ce-b25b-681f7a461afb" />

https://github.com/quinn-kettle-qff/bell-state-workshop/commit/5383f27ca41b82f124712d147ff996db9b6dc373

IBM_QUANTUM_TOKEN=this-is-not-a-real-token-nice-try-but-keep-reading
IBM_QUANTUM_CHANNEL=ibm_quantum
QFF_WORKSHOP_SECRET=QFF{3nt4ngl3d_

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

didnt solve just evidence collecting
second part was from qasm circuits each circuit a word
third part
<img width="876" height="685" alt="image" src="https://github.com/user-attachments/assets/c1fa6ed8-0f50-4d96-becb-162c20b5ac2a" />


## One Query
The challenge provided a QASM quantum circuit containing 192 data qubits and one ancilla qubit. The circuit used quantum gates such as Hadamard, CNOT, CZ, and SWAP to encode information into the quantum state.

I analysed the circuit using stabilizer simulation and extracted the final measurement bits. Grouping the 192 bits into 8-bit bytes and converting them to ASCII revealed

## Grover's vault

iteration=pi/4 (root(2^16/1) =201
2^16 cause it is 16 bit key and 1 combination we want

h=179
i=63
hex of 179 b3
hex of 63 3f 

tried 201 in hex too
and twice b33f 

## The fifth seat
google search the image
found theme as electrons and 
happened on 24 th a monday
nobel price winners were 17 out of 29
lati and longi from google search
tried as monday instead of 24 first

## EVE was bored

bb84 common key for all quantam cropto challenges
10111010 equals 186
sifted bits:
randomly guess the base + or x and 
+ means left right as 1 and up down as 0
x means right tilted 0 left tilted 1

alice 
00010111001000101100010110011100100110000000000000010110000011100100001000010100100001010000111000100110110110011001111111000100100000111001010011001011101000111111111011001000100111001100

bob
01110100100111101011000100001010101001001110010101100100010001111111101001101100101101111100000111010110010011010010010001001001111110000101110001110101011111001001110101001000000011100010

we match the first send 10111010.
alice_basis==bob_bassis check (used ai to match basis)
next 80 bits xor with cipher
convert hex to ascii

## Gate garden
8 qubits measured into 224 classical bits, so 28 bytes total.
Each block preps 1 char, measures, then resets qubits for the next byte.
Most gates are noise (cx pairs, h;h, rz phases) — only X-equivalent flips survive.
Read each 8-bit block little-endian (q[0] = rightmost bit) and convert to ASCII.

tried deleting repeative gates manually to simplify understtod shitty idea

<img width="965" height="392" alt="image" src="https://github.com/user-attachments/assets/75e8809f-7a78-4466-9b02-8c03f746c042" />


## sydrome speaks
Given code = 513
5-qubit
1-logical 
3-distance
anticommute- x/y y/z z/x
same/ I -commute
anit coeff: odd=1 even=0
bin to deci 7,0,3,4,7,5,6,12,3,1
byte=high*16+low only odd
7,0 - 112
3,4 - 52
7,5 - 117
6,2 - 108
3,1 - 49
convert to ascii


## shor's Recipt
goal is to factor n = 10403 using shor's algorithm (n = p \times q). pick a = 2 and find repeating period r of 2^x \bmod 10403. apply continued fractions to quantum measurements \rightarrow period r = 5100 (verified: 2^{5100} \bmod 10403 = 1). split r in half \rightarrow x = 2^{2550} \bmod 10403 = 10301. compute \gcd(x - 1, 10403) = 103 and \gcd(x + 1, 10403) = 101


## Matching Bases
key=bb84
match bases for alice and bob (used ai to match bases)
split as 8 bits the entire data
xor with cipherin message file 

## Ghost in the Fourier Basis

t_k = lowest k bits of y / 2^k, so build y LSB first.
t1=0.50 gives bit0=1, t2=0.75 gives bits=11, t3=0.88 gives bits=111, etc.
Each step only 2 options, 0.5 apart, rounding error 0.005, so pick closer one.
Repeat till t40 gives y = 0x3168224767.
x = y - 0xC0FFEE1234 = 0x7068343533 = ph453

## simon says
three hex convert to bin =y
simon rule: y.s=0
s=24 byte
xor y and x wherever y=1 we took the s position
and got 24 bits from three eqn we split 24 bits to three parts
thn converted three parts to ascii to get x0r 

