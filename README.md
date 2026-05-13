# Snake Spline Fitting MVP

This is a dependency-free browser MVP for visualizing active contour fitting.

## Run

```bash
python3 -m http.server 4173
```

Then open:

```text
http://localhost:4173/snake-spline-mvp/
```

## MVP Features

- Built-in image objects: leaf, bottle, crescent, gear-like part.
- Custom initial contour: choose an initialization mode, set control point count, and drag points on the canvas.
- Iterative fitting visualization: initial spline, active snake, edge points, motion trail, iteration count, and average edge distance.
- Image input diversity: upload an image or capture one from the front camera, then extract the main subject with thresholding and largest-component filtering.

## Notes

The fitting implementation is intentionally lightweight for frontend teaching use. It approximates a Snake/B-spline workflow with internal smoothing forces and nearest-edge attraction, so the deformation process is visible and interactive without a Python backend.
