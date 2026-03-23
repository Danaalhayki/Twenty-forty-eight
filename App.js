import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import {
  Animated,
  Dimensions,
  LayoutAnimation,
  PanResponder,
  Platform,
  SafeAreaView,
  StyleSheet,
  Text,
  Pressable,
  TouchableOpacity,
  UIManager,
  View,
} from 'react-native';

const GRID_SIZE = 4;
const START_TILES_MIN = 3;
const START_TILES_MAX = 4;
const TILE_CHANCE_FOUR = 0.1; // 10% chance of 4, 90% chance of 2

// Enable LayoutAnimation on Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const createEmptyBoard = () =>
  Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(0));

const copyBoard = (board) => board.map((row) => [...row]);

const boardsEqual = (a, b) =>
  a.every((row, i) => row.every((cell, j) => cell === b[i][j]));

const getRandomEmptyCell = (board) => {
  const empties = [];
  for (let i = 0; i < GRID_SIZE; i += 1) {
    for (let j = 0; j < GRID_SIZE; j += 1) {
      if (board[i][j] === 0) {
        empties.push({ row: i, col: j });
      }
    }
  }
  if (empties.length === 0) return null;
  return empties[Math.floor(Math.random() * empties.length)];
};

const addRandomTile = (board) => {
  const cell = getRandomEmptyCell(board);
  if (!cell) return board;
  const value = Math.random() < TILE_CHANCE_FOUR ? 4 : 2;
  const newBoard = copyBoard(board);
  newBoard[cell.row][cell.col] = value;
  return newBoard;
};

const moveAndMergeLine = (line) => {
  const filtered = line.filter((v) => v !== 0);
  const result = [];
  let scoreEarned = 0;

  for (let i = 0; i < filtered.length; i += 1) {
    if (i < filtered.length - 1 && filtered[i] === filtered[i + 1]) {
      const merged = filtered[i] * 2;
      result.push(merged);
      scoreEarned += merged;
      i += 1; // skip next
    } else {
      result.push(filtered[i]);
    }
  }

  while (result.length < GRID_SIZE) {
    result.push(0);
  }

  return { line: result, scoreEarned };
};

const transpose = (board) => {
  const result = createEmptyBoard();
  for (let i = 0; i < GRID_SIZE; i += 1) {
    for (let j = 0; j < GRID_SIZE; j += 1) {
      result[i][j] = board[j][i];
    }
  }
  return result;
};

const reverseRows = (board) => board.map((row) => [...row].reverse());

const applyMove = (board, direction) => {
  let working = copyBoard(board);
  let scoreEarnedTotal = 0;

  if (direction === 'up' || direction === 'down') {
    working = transpose(working);
  }
  if (direction === 'right' || direction === 'down') {
    working = reverseRows(working);
  }

  for (let i = 0; i < GRID_SIZE; i += 1) {
    const { line, scoreEarned } = moveAndMergeLine(working[i]);
    working[i] = line;
    scoreEarnedTotal += scoreEarned;
  }

  if (direction === 'right' || direction === 'down') {
    working = reverseRows(working);
  }
  if (direction === 'up' || direction === 'down') {
    working = transpose(working);
  }

  return { board: working, scoreEarned: scoreEarnedTotal };
};

const hasMovesAvailable = (board) => {
  // Any empty cell?
  for (let i = 0; i < GRID_SIZE; i += 1) {
    for (let j = 0; j < GRID_SIZE; j += 1) {
      if (board[i][j] === 0) return true;
    }
  }

  // Any adjacent equal tiles?
  for (let i = 0; i < GRID_SIZE; i += 1) {
    for (let j = 0; j < GRID_SIZE; j += 1) {
      const value = board[i][j];
      if (i + 1 < GRID_SIZE && board[i + 1][j] === value) return true;
      if (j + 1 < GRID_SIZE && board[i][j + 1] === value) return true;
    }
  }

  return false;
};

const { width } = Dimensions.get('window');
const BOARD_PADDING = 16;
const BOARD_SIZE = Math.min(width - BOARD_PADDING * 2, 360);
const CELL_GAP = 8;
const CELL_SIZE = (BOARD_SIZE - CELL_GAP * (GRID_SIZE + 1)) / GRID_SIZE;

const getTileBackgroundColor = (value) => {
  switch (value) {
    case 0:
      return '#1f2937';
    case 2:
      return '#e5e7eb';
    case 4:
      return '#d1d5db';
    case 8:
      return '#fb923c';
    case 16:
      return '#f97316';
    case 32:
      return '#ef4444';
    case 64:
      return '#dc2626';
    case 128:
      return '#fbbf24';
    case 256:
      return '#f59e0b';
    case 512:
      return '#facc15';
    case 1024:
      return '#a78bfa';
    case 2048:
      return '#22c55e';
    default:
      return '#0ea5e9';
  }
};

const getTileTextColor = (value) => (value <= 4 ? '#111827' : '#0b1220');

const getTileFontSize = (value) => {
  const digits = String(value).length;
  if (digits <= 1) return 30;
  if (digits === 2) return 28;
  if (digits === 3) return 24;
  if (digits === 4) return 20;
  return 18;
};

const shadow = Platform.select({
  ios: {
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
  },
  android: {
    elevation: 8,
  },
  default: {},
});

export default function App() {
  const [board, setBoard] = useState(createEmptyBoard());
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);

  const prevBoardRef = useRef(createEmptyBoard());
  const tileScalesRef = useRef(
    Array.from({ length: GRID_SIZE }, () =>
      Array.from({ length: GRID_SIZE }, () => new Animated.Value(1))
    )
  );
  const newButtonScale = useRef(new Animated.Value(1)).current;

  const animateLayout = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
  };

  const triggerTileAnimations = useCallback((nextBoard) => {
    const prev = prevBoardRef.current;
    const scales = tileScalesRef.current;

    for (let r = 0; r < GRID_SIZE; r += 1) {
      for (let c = 0; c < GRID_SIZE; c += 1) {
        const before = prev[r][c];
        const after = nextBoard[r][c];
        const scale = scales[r][c];

        if (before === after) continue;

        // New tile appears
        if (before === 0 && after !== 0) {
          scale.setValue(0.6);
          Animated.spring(scale, {
            toValue: 1,
            speed: 24,
            bounciness: 10,
            useNativeDriver: true,
          }).start();
          continue;
        }

        // Merge pulse
        if (before !== 0 && after > before) {
          scale.setValue(1);
          Animated.sequence([
            Animated.spring(scale, {
              toValue: 1.12,
              speed: 28,
              bounciness: 8,
              useNativeDriver: true,
            }),
            Animated.spring(scale, {
              toValue: 1,
              speed: 28,
              bounciness: 10,
              useNativeDriver: true,
            }),
          ]).start();
        }
      }
    }

    prevBoardRef.current = copyBoard(nextBoard);
  }, []);

  const startNewGame = useCallback(() => {
    let newBoard = createEmptyBoard();
    const tilesToAdd =
      START_TILES_MIN +
      Math.floor(Math.random() * (START_TILES_MAX - START_TILES_MIN + 1));
    for (let i = 0; i < tilesToAdd; i += 1) {
      newBoard = addRandomTile(newBoard);
    }
    setBoard(newBoard);
    setScore(0);
    setGameOver(false);
    prevBoardRef.current = copyBoard(newBoard);
    // tiny delight on restart
    Haptics.selectionAsync().catch(() => {});
  }, []);

  useEffect(() => {
    startNewGame();
  }, [startNewGame]);

  const handleMove = useCallback(
    (direction) => {
      if (gameOver) return;

      const before = board;
      const { board: movedBoard, scoreEarned } = applyMove(before, direction);

      if (boardsEqual(before, movedBoard)) {
        return; // no change, no new tile
      }

      let nextBoard = addRandomTile(movedBoard);
      animateLayout();

      const nextScore = score + scoreEarned;
      setBoard(nextBoard);
      setScore(nextScore);
      if (nextScore > bestScore) {
        setBestScore(nextScore);
      }

      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      triggerTileAnimations(nextBoard);

      if (!hasMovesAvailable(nextBoard)) {
        setGameOver(true);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(
          () => {}
        );
      }
    },
    [board, score, bestScore, gameOver, triggerTileAnimations]
  );

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, gestureState) => {
          const { dx, dy } = gestureState;
          return Math.abs(dx) > 10 || Math.abs(dy) > 10;
        },
        onPanResponderRelease: (_, gestureState) => {
          const { dx, dy } = gestureState;
          const absDx = Math.abs(dx);
          const absDy = Math.abs(dy);
          const threshold = 20;

          if (absDx < threshold && absDy < threshold) return;

          if (absDx > absDy) {
            if (dx > 0) {
              handleMove('right');
            } else {
              handleMove('left');
            }
          } else if (dy > 0) {
            handleMove('down');
          } else {
            handleMove('up');
          }
        },
      }),
    [handleMove]
  );

  const hasWon = useMemo(
    () => board.some((row) => row.some((cell) => cell === 2048)),
    [board]
  );

  useEffect(() => {
    if (hasWon) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => {}
      );
    }
  }, [hasWon]);

  const pressNewButtonIn = () => {
    Animated.spring(newButtonScale, {
      toValue: 0.96,
      speed: 30,
      bounciness: 8,
      useNativeDriver: true,
    }).start();
  };

  const pressNewButtonOut = () => {
    Animated.spring(newButtonScale, {
      toValue: 1,
      speed: 30,
      bounciness: 10,
      useNativeDriver: true,
    }).start();
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />
      <LinearGradient
        pointerEvents="none"
        colors={['#0ea5e9', '#8b5cf6', '#0b1220']}
        locations={[0, 0.45, 1]}
        style={styles.backgroundDecor}
      />
      <View style={styles.container}>
        <View style={styles.header}>
          <View>
            <View style={styles.titleRow}>
              <Text style={styles.title}>2048</Text>
              <View style={styles.pill}>
                <Text style={styles.pillText}>Swipe</Text>
              </View>
            </View>
            <Text style={styles.subtitle}>Merge tiles and reach the goal.</Text>
          </View>
          <Animated.View style={{ transform: [{ scale: newButtonScale }] }}>
            <Pressable
              onPress={startNewGame}
              onPressIn={pressNewButtonIn}
              onPressOut={pressNewButtonOut}
              style={({ pressed }) => [
                styles.primaryButton,
                pressed && { opacity: 0.92 },
              ]}
              hitSlop={8}
            >
              <LinearGradient
                colors={['#22c55e', '#86efac']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.primaryButtonGradient}
              >
                <Text style={styles.primaryButtonText}>New</Text>
              </LinearGradient>
            </Pressable>
          </Animated.View>
        </View>

        <View style={styles.scoresRow}>
          <View style={[styles.scoreCard, shadow]}>
            <Text style={styles.scoreLabel}>SCORE</Text>
            <Text style={styles.scoreValue}>{score}</Text>
          </View>
          <View style={[styles.scoreCard, shadow]}>
            <Text style={styles.scoreLabel}>BEST</Text>
            <Text style={styles.scoreValue}>{bestScore}</Text>
          </View>
        </View>

        <View style={styles.boardWrapper} {...panResponder.panHandlers}>
          <View style={[styles.boardBackground, shadow]}>
            {Array.from({ length: GRID_SIZE }).map((_, rowIndex) => (
              <View key={`row-bg-${rowIndex}`} style={styles.boardRow}>
                {Array.from({ length: GRID_SIZE }).map((__, colIndex) => (
                  <View
                    key={`cell-bg-${rowIndex}-${colIndex}`}
                    style={[styles.cell, styles.emptyCell]}
                  />
                ))}
              </View>
            ))}
          </View>

          <View style={styles.tilesLayer} pointerEvents="none">
            {board.map((row, rowIndex) => (
              <View key={`row-${rowIndex}`} style={styles.boardRow}>
                {row.map((value, colIndex) => {
                  const isEmpty = value === 0;
                  const scale = tileScalesRef.current[rowIndex][colIndex];
                  return (
                    <Animated.View
                      key={`cell-${rowIndex}-${colIndex}`}
                      style={[
                        styles.cell,
                        {
                          backgroundColor: getTileBackgroundColor(value),
                        },
                        !isEmpty && styles.tile,
                        !isEmpty && shadow,
                        { transform: [{ scale }] },
                      ]}
                    >
                      {!isEmpty && (
                        <Text
                          style={[
                            styles.tileText,
                            { color: getTileTextColor(value) },
                            { fontSize: getTileFontSize(value) },
                          ]}
                        >
                          {value}
                        </Text>
                      )}
                    </Animated.View>
                  );
                })}
              </View>
            ))}
          </View>

          {(gameOver || hasWon) && (
            <View style={styles.overlay}>
              <View style={[styles.overlayCard, shadow]}>
                <Text style={styles.overlayTitle}>
                  {hasWon ? 'You win!' : 'Game over'}
                </Text>
                <Text style={styles.overlayText}>
                  {hasWon
                    ? 'You reached 2048. Keep going for a high score!'
                    : 'No more moves available.'}
                </Text>
                <View style={styles.overlayButtons}>
                  <TouchableOpacity
                    style={styles.overlayPrimaryButton}
                    onPress={startNewGame}
                  >
                    <LinearGradient
                      colors={['#22c55e', '#86efac']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.overlayPrimaryButtonGradient}
                    >
                      <Text style={styles.overlayPrimaryButtonText}>
                        Try Again
                      </Text>
                    </LinearGradient>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          )}
        </View>

        <View style={styles.hints}>
          <Text style={styles.hintText}>
            Pro tip: make longer swipes for more reliable moves.
          </Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#0b1220',
  },
  backgroundDecor: {
    position: 'absolute',
    top: -220,
    left: -180,
    right: -180,
    height: 520,
    opacity: 0.22,
    borderBottomLeftRadius: 220,
    borderBottomRightRadius: 220,
  },
  container: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 8,
    alignItems: 'center',
  },
  header: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  title: {
    fontSize: 46,
    fontWeight: '800',
    color: '#e5e7eb',
    letterSpacing: 0.5,
  },
  pill: {
    backgroundColor: 'rgba(229, 231, 235, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(229, 231, 235, 0.16)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  pillText: {
    color: '#e5e7eb',
    fontWeight: '700',
    fontSize: 12,
    letterSpacing: 0.4,
  },
  subtitle: {
    fontSize: 14,
    color: 'rgba(229, 231, 235, 0.75)',
    marginTop: 4,
  },
  scoresRow: {
    width: '100%',
    flexDirection: 'row',
    gap: 12,
    marginBottom: 14,
  },
  scoreCard: {
    flex: 1,
    backgroundColor: 'rgba(31, 41, 55, 0.7)',
    borderWidth: 1,
    borderColor: 'rgba(229, 231, 235, 0.08)',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  scoreLabel: {
    fontSize: 12,
    color: 'rgba(229, 231, 235, 0.7)',
    fontWeight: '700',
    letterSpacing: 1,
  },
  scoreValue: {
    fontSize: 26,
    color: '#e5e7eb',
    fontWeight: '800',
    marginTop: 6,
  },
  primaryButton: {
    borderRadius: 14,
    overflow: 'hidden',
    ...shadow,
  },
  primaryButtonGradient: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    color: '#0b1220',
    fontWeight: '700',
    fontSize: 14,
    letterSpacing: 0.6,
  },
  boardWrapper: {
    width: BOARD_SIZE,
    height: BOARD_SIZE,
    justifyContent: 'center',
    alignItems: 'center',
  },
  boardBackground: {
    position: 'absolute',
    width: BOARD_SIZE,
    height: BOARD_SIZE,
    backgroundColor: 'rgba(31, 41, 55, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(229, 231, 235, 0.08)',
    borderRadius: 18,
    padding: CELL_GAP,
  },
  tilesLayer: {
    position: 'absolute',
    width: BOARD_SIZE,
    height: BOARD_SIZE,
    padding: CELL_GAP,
  },
  boardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: CELL_GAP,
  },
  cell: {
    width: CELL_SIZE,
    height: CELL_SIZE,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyCell: {
    backgroundColor: 'rgba(229, 231, 235, 0.08)',
  },
  tile: {
    borderWidth: 1,
    borderColor: 'rgba(17, 24, 39, 0.08)',
  },
  tileText: {
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(11, 18, 32, 0.62)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  overlayCard: {
    width: '100%',
    backgroundColor: 'rgba(17, 24, 39, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(229, 231, 235, 0.10)',
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingVertical: 18,
    alignItems: 'center',
  },
  overlayTitle: {
    fontSize: 32,
    fontWeight: '800',
    color: '#e5e7eb',
    marginBottom: 8,
  },
  overlayText: {
    fontSize: 16,
    color: 'rgba(229, 231, 235, 0.78)',
    marginBottom: 14,
    textAlign: 'center',
  },
  overlayButtons: {
    width: '100%',
    marginTop: 6,
  },
  overlayPrimaryButton: {
    borderRadius: 14,
    overflow: 'hidden',
  },
  overlayPrimaryButtonGradient: {
    paddingVertical: 12,
    alignItems: 'center',
  },
  overlayPrimaryButtonText: {
    color: '#0b1220',
    fontWeight: '800',
    fontSize: 14,
    letterSpacing: 0.6,
  },
  hints: {
    marginTop: BOARD_PADDING,
  },
  hintText: {
    fontSize: 13,
    color: 'rgba(229, 231, 235, 0.65)',
    textAlign: 'center',
  },
});
