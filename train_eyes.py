"""Trains Delta's learned eyes (step 2 of 2). Step 1 is `npm run lessons` in web/.

    uv run train_eyes.py

A small neural network looks at each practice board and learns what Delta's own 19
numbers get wrong about it, so that the two together agree with Stockfish. The result
is lessons/new-eyes.json. `npm run exam` in web/ then checks whether it plays better.
"""

import argparse
import base64
import json
import math
import os
import time
from pathlib import Path

import numpy as np
import torch
from torch import nn

HERE = Path(__file__).parent
LESSON_BYTES = 70  # must match web/scripts/lesson-size.js
WINNING = 0.00368  # turns a score into winning chances, the same way Lichess does
SCALE = 400  # what an output of 1 from the network means, in hundredths of a pawn
WHOLE = 512  # the saved numbers are multiplied by this and rounded
LARGEST = 1.98  # no number may grow bigger than this, so 32 pieces' worth still fits in 16 bits

device = "cuda" if torch.cuda.is_available() else "cpu"


def report(**progress):
    """Lets the website's Lessons tab follow along."""
    if "REPORT" in os.environ:
        print("@" + json.dumps(progress), flush=True)


class Eyes(nn.Module):
    """Sees the board twice, once from each player's side, then compares the two."""

    def __init__(self, hidden, stages=1, squared=False):
        super().__init__()
        self.stages, self.squared = stages, squared
        self.look = nn.Linear(768, hidden)  # 12 kinds of piece x 64 squares
        self.compare = nn.Linear(hidden * 2, stages)  # one for each stage of the game, by pieces left
        nn.init.uniform_(self.look.weight, -0.05, 0.05)

    def forward(self, mine, theirs):
        seen = torch.cat([self.look(mine), self.look(theirs)], 1).clamp(0, 1)
        if self.squared:
            seen = seen * seen
        stage = (mine.sum(1).long() - 2) * self.stages // 31
        return self.compare(seen).gather(1, stage.unsqueeze(1)).squeeze(1) * SCALE


def load_lessons(path):
    raw = np.fromfile(path, np.uint8)
    raw = raw[: len(raw) // LESSON_BYTES * LESSON_BYTES].reshape(-1, LESSON_BYTES)
    scores = raw[:, 66:].copy().view("<i2").astype(np.float32)
    return [torch.from_numpy(part.copy()).to(device) for part in (raw[:, :64], raw[:, 64], scores)]


def mirror_half(boards):
    """Swaps left and right on about half the boards, which makes the lessons go further."""
    mirrored = boards.reshape(-1, 8, 8).flip(2).reshape(-1, 64)
    return torch.where(torch.rand(len(boards), 1, device=boards.device) < 0.5, mirrored, boards)


def see(boards, black_to_move):
    """Turns boards into the 768 yes-or-no inputs, from the mover's side and the other's."""
    pieces = nn.functional.one_hot(boards.long(), 13)[:, :, 1:].float()  # board, square, piece
    white = pieces.transpose(1, 2)
    # Black sees the board turned over, with the colors swapped.
    black = torch.cat([white[:, 6:], white[:, :6]], 1).reshape(-1, 12, 8, 8).flip(2)
    white, black = white.flatten(1), black.flatten(1)
    turn = black_to_move.bool().unsqueeze(1)
    return torch.where(turn, black, white), torch.where(turn, white, black)


def train(args):
    boards, turns, scores = load_lessons(args.lessons)
    # Keep some boards back, to check it learned patterns and didn't just memorize.
    test = len(boards) // 20
    count = len(boards) - test
    print(f"{count:,} lessons to learn from, and {test:,} kept back for testing, on {device}")

    eyes = Eyes(args.hidden, args.stages, args.squared).to(device)
    optimizer = torch.optim.AdamW(eyes.parameters(), lr=args.rate, weight_decay=0.01)
    steps = args.epochs * (count // args.batch)
    schedule = torch.optim.lr_scheduler.OneCycleLR(optimizer, args.rate, total_steps=steps, pct_start=0.1)

    def mistake(rows, network=True, mirror=False):
        stockfish, delta = scores[rows].T
        seen = mirror_half(boards[rows]) if mirror else boards[rows]
        correction = eyes(*see(seen, turns[rows])) if network else 0
        return ((torch.sigmoid(WINNING * (delta + correction)) - torch.sigmoid(WINNING * stockfish)) ** 2).mean()

    def exam(network=True):
        rows = torch.arange(count, count + test, device=device).split(args.batch)
        with torch.no_grad():
            return math.sqrt(sum(mistake(part, network).item() * len(part) for part in rows) / test) * 100

    before = exam(network=False)
    report(before=before)
    print(f"Before learning, Delta's guess is off by {before:.2f} points out of 100")
    began = time.time()
    for epoch in range(1, args.epochs + 1):
        total = 0
        for rows in torch.randperm(count, device=device)[: count // args.batch * args.batch].split(args.batch):
            loss = mistake(rows, mirror=True)
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()
            schedule.step()
            with torch.no_grad():
                eyes.look.weight.clamp_(-LARGEST, LARGEST)
                eyes.look.bias.clamp_(-0.5, 0.5)
            total += loss.detach()
        report(part=epoch / args.epochs)
        if epoch % args.report == 0 or epoch == args.epochs:
            learned = math.sqrt(total.item() / (count // args.batch)) * 100
            off_by = exam()
            report(offBy=off_by)
            print(f"Lap {epoch:3}: off by {off_by:.2f} on new boards, {learned:.2f} on studied ones ({time.time() - began:.0f}s)")
    return eyes, count


def save(eyes, count, path):
    def pack(numbers):
        whole = (numbers.detach().cpu().numpy() * WHOLE).round().astype("<i2")
        return base64.b64encode(whole.tobytes()).decode()

    path.write_text(
        json.dumps(
            {
                "lessons": count,
                "hidden": eyes.compare.in_features // 2,
                "stages": eyes.stages,
                "squared": eyes.squared,
                "whole": WHOLE,
                "look": pack(eyes.look.weight.T.contiguous()),  # one row per input
                "lookStart": pack(eyes.look.bias),
                "compare": (eyes.compare.weight.flatten() * SCALE).tolist(),
                "compareStart": (eyes.compare.bias * SCALE).tolist(),
            }
        )
    )
    print(f"Saved {path}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train Delta's learned eyes.")
    parser.add_argument("--lessons", type=Path, default=HERE / "lessons/positions.bin")
    parser.add_argument("--output", type=Path, default=HERE / "lessons/new-eyes.json")
    parser.add_argument("--hidden", type=int, default=64, help="network size: bigger is smarter but slower")
    parser.add_argument("--stages", type=int, default=8, help="how many stages of the game get their own numbers")
    parser.add_argument("--squared", action=argparse.BooleanOptionalAction, default=True, help="square what it sees, so strong signs count for more")
    parser.add_argument("--epochs", type=int, default=80, help="laps through all the lessons")
    parser.add_argument("--batch", type=int, default=8192)
    parser.add_argument("--rate", type=float, default=0.003)
    parser.add_argument("--report", type=int, default=5)
    args = parser.parse_args()
    save(*train(args), args.output)
