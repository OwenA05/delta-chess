"""Turns a trained network into the file Delta reads.

    .venv/bin/python lab/pack.py CHECKPOINT_FOLDER BOARDS.epd OUT.bin

The trainer also saves its exact numbers. The trainer rounds the second
layer so roughly that it moves scores by 0.1 pawns, so this does it better. It also puts neurons that are often
busy at the same time next to each other, so Delta can skip more zeros. The order makes no
difference to the scores.
"""

import sys

import numpy as np

AREAS, STAGES, MIDDLE, LAST = 8, 8, 16, 32
WHOLE, WHOLE_COMPARE = 255, 128  # must match engine/src/eyes.rs
KING_AREAS = [0, 1, 2, 3, 4, 4, 5, 5] + [6] * 8 + [7] * 16

folder, boards, out = sys.argv[1:]
numbers = np.fromfile(folder + '/raw.bin', dtype=np.float32)
hidden = (len(numbers) - STAGES * (MIDDLE + LAST * MIDDLE + 2 * LAST + 1)) // (768 * AREAS + 1 + STAGES * MIDDLE)
at = 0


def take(*shape):
    global at
    size = int(np.prod(shape))
    at += size
    return numbers[at - size : at].reshape(shape)


# The exact file leaves out what the king areas share, so the first layer has to come from the
# rounded one.
take(768 * AREAS + 1, hidden)
first = np.fromfile(folder + '/quantised.bin', dtype='<i2', count=(768 * AREAS + 1) * hidden).reshape(-1, hidden)
look, look_start = first[:-1], first[-1]
# The later layers are saved with rows and columns swapped.
compare = take(hidden, STAGES * MIDDLE).T
compare_start = take(STAGES * MIDDLE)
combine = take(MIDDLE, STAGES * LAST).T
combine_start = take(STAGES * LAST)
decide = take(LAST, STAGES).T
decide_start = take(STAGES)

# How often is each neuron busy? Only the first halves are counted, because each is always
# multiplied by its partner in the second half.
half = hidden // 2
busy = np.zeros(half)
lines = open(boards).readlines()
for line in lines[:: max(1, len(lines) // 4000)]:
    pieces = []
    for i, row in enumerate(line.split()[0].split('/')):
        column = 0
        for letter in row:
            if letter.isdigit():
                column += int(letter)
            else:
                pieces.append((letter.islower(), 'pnbrqk'.index(letter.lower()), (7 - i) * 8 + column))
                column += 1
    for side in (False, True):
        king = next(square for color, kind, square in pieces if color == side and kind == 5)
        turn = (56 if side else 0) ^ (7 if king % 8 > 3 else 0)
        king ^= turn
        area = KING_AREAS[king // 8 * 4 + king % 8]
        rows = [area * 768 + (color != side) * 384 + kind * 64 + (square ^ turn) for color, kind, square in pieces]
        seen = np.clip(look[rows].sum(0) + look_start, 0, WHOLE)
        busy += seen[:half] * seen[half:] >= 512

order = np.argsort(-busy, kind='stable')
look, look_start = (part[..., np.concatenate([order, order + half])] for part in (look, look_start))
compare = compare[:, np.concatenate([order, order + half])]

with open(out, 'wb') as file:
    for part in (look, look_start):
        file.write(part.tobytes())
    file.write(np.clip(np.round(compare * WHOLE_COMPARE), -127, 127).astype('i1').tobytes())
    for part in (compare_start, combine, combine_start, decide, decide_start):
        file.write(part.astype('<f4').tobytes())
print(f'{hidden} neurons, {len(numbers):,} numbers')
