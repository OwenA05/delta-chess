//! Lets chess programs play Delta outside the browser, by speaking UCI. Used to measure how
//! strong it is. The first word after the command is the network, made by lab/trainer.
//!
//!   cargo run --release --example uci -- NETWORK

#[path = "../shared/network.rs"]
mod network;

use delta::board::{Board, Move};
use delta::imagination::{Brain, Limits, RANGES, USUAL};
use std::io::{BufRead, Write, stdout};

const START: &str = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const LETTERS: [char; 5] = ['p', 'n', 'b', 'r', 'q'];

fn square(number: usize) -> String {
    format!("{}{}", (b'a' + (number % 8) as u8) as char, number / 8 + 1)
}

fn name(step: Move) -> String {
    let promotion = if step.promotion() > 0 { LETTERS[step.promotion()].to_string() } else { String::new() };
    square(step.from()) + &square(step.to()) + &promotion
}

fn number(words: &[&str], name: &str) -> Option<f64> {
    words.iter().position(|word| *word == name).and_then(|at| words.get(at + 1)?.parse().ok())
}

fn main() {
    let path = std::env::args().nth(1).expect("which network?");
    let shelves = |megabytes: usize| (megabytes << 20) / 64;
    let mut brain = Brain::new(network::load(&path), shelves(16));
    let mut tunes = USUAL;
    let mut moves: Vec<u16> = Vec::new();
    brain.set_up(START, &[]);
    for line in std::io::stdin().lock().lines() {
        let line = line.unwrap();
        let words: Vec<&str> = line.split_whitespace().collect();
        match words.first().copied().unwrap_or("") {
            "uci" => {
                println!("id name Delta\nid author Delta\noption name Hash type spin default 16 min 1 max 4096");
                println!("option name Threads type spin default 1 min 1 max 1");
                for (name, usual, low, high) in RANGES {
                    println!("option name {name} type spin default {usual} min {low} max {high}");
                }
                println!("uciok");
            }
            "isready" => println!("readyok"),
            "setoption" if words.len() >= 5 => match words[2] {
                "Hash" => {
                    brain = Brain::new(network::load(&path), shelves(words[4].parse().unwrap()));
                    brain.tune(tunes);
                }
                "Threads" => {}
                name => {
                    tunes.set(name, words[4].parse().unwrap());
                    brain.tune(tunes);
                }
            },
            "ucinewgame" => brain.forget(),
            "position" => {
                let split = words.iter().position(|word| *word == "moves").unwrap_or(words.len());
                let fen = if words[1] == "startpos" { START.to_string() } else { words[2..split].join(" ") };
                moves.clear();
                let mut board = Board::from_fen(&fen).expect("bad FEN");
                for word in words.iter().skip(split + 1) {
                    let step = *board.moves(false).as_slice().iter().find(|step| name(**step) == *word).expect("bad move");
                    moves.push(step.0);
                    board = board.play(step).expect("illegal move").0;
                }
                assert!(brain.set_up(&fen, &moves));
            }
            "go" => {
                let mine = |white, black| number(&words, if brain.board.turn == 0 { white } else { black });
                let positions = number(&words, "nodes").map_or(u32::MAX, |n| n as u32);
                let (think_ms, flexible) = if let Some(ms) = number(&words, "movetime") {
                    ((ms - 5.0).max(1.0), false)
                } else if let Some(left) = mine("wtime", "btime") {
                    let more = mine("winc", "binc").unwrap_or(0.0);
                    // Hard moves may take 2.5 times this, so never plan on more than a fifth of what's left.
                    ((left / 20.0 + more * 0.75).min((left - 20.0) / 5.0).max(1.0), true)
                } else {
                    (f64::INFINITY, false)
                };
                let began = std::time::Instant::now();
                match brain.think(&Limits { think_ms, positions, flexible, luck: 0, go_on: false }) {
                    Some(answer) => {
                        let seconds = began.elapsed().as_secs_f64();
                        println!(
                            "info depth {} score cp {} nodes {} nps {} time {}",
                            answer.depth, answer.score, answer.positions,
                            (answer.positions as f64 / seconds) as u64, (seconds * 1000.0) as u64
                        );
                        println!("bestmove {}", name(Move(answer.step as u16)));
                    }
                    None => println!("bestmove 0000"),
                }
            }
            "eval" => println!("{}", brain.look().0),
            "quit" => break,
            _ => {}
        }
        stdout().flush().unwrap();
    }
}
