// Mountains that rise while rivers cut them down (stream power law, solved implicitly).
#include <stdlib.h>
#include <math.h>
#include <string.h>
typedef struct { float h; int i; } Node;
static Node *heap; static int count;
static void push(float h, int i) {
  int k = count++;
  while (k) { int p = (k - 1) >> 1; if (heap[p].h <= h) break; heap[k] = heap[p]; k = p; }
  heap[k].h = h; heap[k].i = i;
}
static Node pop(void) {
  Node top = heap[0], last = heap[--count];
  int k = 0;
  for (;;) {
    int c = 2 * k + 1; if (c >= count) break;
    if (c + 1 < count && heap[c + 1].h < heap[c].h) c++;
    if (heap[c].h >= last.h) break;
    heap[k] = heap[c]; k = c;
  }
  heap[k] = last; return top;
}
static const int X[8] = {1, -1, 0, 0, 1, 1, -1, -1}, Y[8] = {0, 0, 1, -1, 1, -1, 1, -1};
void rivers(float *h, const float *rise, const unsigned char *fixed, float *area, int n, float cell, float K, float m, float dt, int steps, float creep, float talus) {
  int N = n * n;
  heap = malloc(sizeof(Node) * (N + 8));
  int *order = malloc(4 * N), *to = malloc(4 * N);
  unsigned char *seen = malloc(N);
  float *fill = malloc(4 * N), *tmp = malloc(4 * N);
  for (int step = 0; step < steps; step++) {
    memset(seen, 0, N); count = 0;
    for (int i = 0; i < N; i++) if (!fixed[i]) h[i] += rise[i] * dt; else { push(h[i], i); seen[i] = 1; to[i] = i; fill[i] = h[i]; }
    int c = 0;
    while (count) {
      Node a = pop(); int i = a.i, x = i % n, y = i / n; order[c++] = i;
      if (to[i] != i) {
        // downhill along the steepest neighbour that is already drained, else the way the flood came
        float best = 0;
        for (int k = 0; k < 8; k++) {
          int u = x + X[k], v = y + Y[k]; if (u < 0 || v < 0 || u >= n || v >= n) continue;
          int j = v * n + u; float s = (h[i] - h[j]) / (k < 4 ? 1.f : 1.41421f);
          if (s > best && seen[j] == 2) { best = s; to[i] = j; }
        }
      }
      seen[i] = 2;
      for (int k = 0; k < 8; k++) {
        int u = x + X[k], v = y + Y[k]; if (u < 0 || v < 0 || u >= n || v >= n) continue;
        int j = v * n + u; if (seen[j]) continue;
        seen[j] = 1; to[j] = i; fill[j] = h[j] > a.h ? h[j] : a.h + 1e-4f; push(fill[j], j);
      }
    }
    for (int i = 0; i < N; i++) area[i] = cell * cell;
    for (int k = c - 1; k >= 0; k--) { int i = order[k]; if (to[i] != i) area[to[i]] += area[i]; }
    for (int k = 0; k < c; k++) {
      int i = order[k], r = to[i]; if (r == i || h[i] <= h[r]) continue;
      int diagonal = (i % n != r % n) && (i / n != r / n);
      float d = cell * (diagonal ? 1.41421f : 1.f), f = K * dt * powf(area[i], m) / d;
      h[i] = (h[i] + f * h[r]) / (1 + f);
      if (h[i] > h[r] + talus * d) h[i] = h[r] + talus * d;
    }
    // soil creeps
    memcpy(tmp, h, 4 * N);
    for (int y = 1; y < n - 1; y++) for (int x = 1; x < n - 1; x++) {
      int i = y * n + x; if (fixed[i]) continue;
      h[i] += creep * ((tmp[i - 1] + tmp[i + 1] + tmp[i - n] + tmp[i + n]) * .2f + (tmp[i - n - 1] + tmp[i - n + 1] + tmp[i + n - 1] + tmp[i + n + 1]) * .05f - tmp[i]);
    }
  }
  free(heap); free(order); free(to); free(seen); free(fill); free(tmp);
}
