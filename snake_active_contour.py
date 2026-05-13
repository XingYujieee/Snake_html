"""
Standalone Snake / Active Contour demo.

Usage:
    python3 snake_active_contour.py
    python3 snake_active_contour.py --image input.jpg --output result.png

Dependencies:
    pip install numpy matplotlib opencv-python
"""

import argparse

import cv2 as cv
import matplotlib.pyplot as plt
import numpy as np


def negative_gaussian_potential(gray, blur_size=5, sigma=3.0):
    """Compute negative Gaussian edge potential: E_ext = -|grad(G_sigma * I)|^2."""
    blurred = cv.GaussianBlur(gray, (blur_size, blur_size), sigmaX=sigma)
    dx = cv.Sobel(blurred, cv.CV_64F, 1, 0, ksize=3)
    dy = cv.Sobel(blurred, cv.CV_64F, 0, 1, ksize=3)
    return -(dx * dx + dy * dy)


def cyclic_pentadiagonal_matrix(alpha, beta, n):
    """Build the 5-diagonal cyclic internal-energy matrix for a closed snake."""
    a = 2 * alpha + 6 * beta
    b = -(alpha + 4 * beta)
    c = beta

    matrix = a * np.eye(n)
    matrix += b * np.roll(np.eye(n), 1, axis=0)
    matrix += b * np.roll(np.eye(n), -1, axis=0)
    matrix += c * np.roll(np.eye(n), 2, axis=0)
    matrix += c * np.roll(np.eye(n), -2, axis=0)
    return matrix


def ellipse_contour(center, radius, n=160):
    """Create a periodic ellipse initial contour as an (N, 2) array of x, y points."""
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    x = center[0] + radius[0] * np.cos(t)
    y = center[1] + radius[1] * np.sin(t)
    return np.column_stack([x, y])


def bilinear_sample(image, x, y):
    """Sample image values at floating-point x, y coordinates."""
    h, w = image.shape
    x = np.clip(x, 0, w - 2)
    y = np.clip(y, 0, h - 2)

    x0 = np.floor(x).astype(int)
    y0 = np.floor(y).astype(int)
    x1 = x0 + 1
    y1 = y0 + 1

    wx = x - x0
    wy = y - y0

    top = (1 - wx) * image[y0, x0] + wx * image[y0, x1]
    bottom = (1 - wx) * image[y1, x0] + wx * image[y1, x1]
    return (1 - wy) * top + wy * bottom


def active_contour(
    gray,
    init_snake,
    alpha=0.04,
    beta=0.12,
    gamma=1.0,
    w_edge=1.0,
    max_px_move=1.0,
    max_iterations=2500,
    min_iterations=20,
    convergence=0.05,
):
    """
    Fit a closed Snake to image edges using implicit internal-energy update.

    Parameters:
        gray: 2D grayscale image, uint8 or float.
        init_snake: (N, 2) x,y contour points. Do not duplicate first/last point.
        alpha: length/elasticity weight. Higher values contract faster.
        beta: smoothness/rigidity weight. Higher values make curve smoother.
        gamma: implicit time-step stabilizer.
        w_edge: edge attraction strength.
        max_px_move: maximum movement per point per iteration.
        max_iterations: iteration limit.
        convergence: average per-point movement threshold.
    """
    gray = gray.astype(np.float64)
    snake = init_snake.astype(np.float64).copy()
    n = snake.shape[0]

    energy = negative_gaussian_potential(gray)
    fx = cv.Sobel(energy, cv.CV_64F, 1, 0, ksize=3)
    fy = cv.Sobel(energy, cv.CV_64F, 0, 1, ksize=3)

    scale = max(np.max(np.abs(fx)), np.max(np.abs(fy)), 1e-9)
    fx = w_edge * fx / scale
    fy = w_edge * fy / scale

    a = cyclic_pentadiagonal_matrix(alpha, beta, n)
    inv = np.linalg.inv(a + gamma * np.eye(n))

    errors = []
    h, w = gray.shape

    for _ in range(max_iterations):
        previous = snake.copy()
        x = snake[:, 0]
        y = snake[:, 1]

        force_x = bilinear_sample(fx, x, y)
        force_y = bilinear_sample(fy, x, y)

        next_x = inv @ (gamma * x + force_x)
        next_y = inv @ (gamma * y + force_y)

        dx = next_x - x
        dy = next_y - y
        move = np.hypot(dx, dy)
        scale_move = np.minimum(1.0, max_px_move / np.maximum(move, 1e-9))

        snake[:, 0] = np.clip(x + dx * scale_move, 0, w - 1)
        snake[:, 1] = np.clip(y + dy * scale_move, 0, h - 1)

        err = np.mean(np.hypot(snake[:, 0] - previous[:, 0], snake[:, 1] - previous[:, 1]))
        errors.append(err)
        if len(errors) >= min_iterations and err < convergence:
            break

    return snake, errors


def synthetic_demo_image(size=(420, 520)):
    """Create a simple synthetic target so the script can run without input files."""
    h, w = size
    image = np.zeros((h, w), dtype=np.uint8)
    center = (w // 2, h // 2)

    points = []
    for i in range(180):
        angle = i * 2 * np.pi / 180
        radius = 122 * (1 + 0.14 * np.sin(3 * angle) + 0.08 * np.cos(5 * angle))
        x = int(center[0] + radius * np.cos(angle))
        y = int(center[1] + radius * 0.76 * np.sin(angle))
        points.append([x, y])
    cv.fillPoly(image, [np.array(points, dtype=np.int32)], 230)
    image = cv.GaussianBlur(image, (3, 3), 0)
    return image


def load_gray(path):
    gray = cv.imread(path, cv.IMREAD_GRAYSCALE)
    if gray is None:
        raise FileNotFoundError(f"Could not read image: {path}")
    return gray


def show_result(gray, init, fitted, errors, output_path=None):
    fig, axes = plt.subplots(1, 2, figsize=(11, 5))

    axes[0].imshow(gray, cmap="gray")
    axes[0].plot(init[:, 0], init[:, 1], "--", color="tomato", lw=1.5, label="initial")
    axes[0].plot(fitted[:, 0], fitted[:, 1], color="lime", lw=2, label="fitted")
    axes[0].set_title("Snake contour fitting")
    axes[0].axis("off")
    axes[0].legend(loc="lower right")

    axes[1].plot(errors, color="teal", lw=2)
    axes[1].set_title("Convergence")
    axes[1].set_xlabel("iteration")
    axes[1].set_ylabel("mean point movement")
    axes[1].grid(True, alpha=0.25)

    fig.tight_layout()
    if output_path:
        fig.savefig(output_path, dpi=180)
    else:
        plt.show()


def main():
    parser = argparse.ArgumentParser(description="Standalone Snake active contour fitting.")
    parser.add_argument("--image", help="Input image path. If omitted, uses a synthetic demo.")
    parser.add_argument("--output", help="Save visualization to this path instead of showing it.")
    parser.add_argument("--points", type=int, default=180, help="Number of snake control points.")
    parser.add_argument("--alpha", type=float, default=0.04)
    parser.add_argument("--beta", type=float, default=0.08)
    parser.add_argument("--gamma", type=float, default=1.0)
    parser.add_argument("--edge", type=float, default=2.0, help="Edge attraction weight.")
    args = parser.parse_args()

    gray = load_gray(args.image) if args.image else synthetic_demo_image()
    h, w = gray.shape
    init = ellipse_contour((w / 2, h / 2), (w * 0.28, h * 0.24), n=args.points)

    fitted, errors = active_contour(
        gray,
        init,
        alpha=args.alpha,
        beta=args.beta,
        gamma=args.gamma,
        w_edge=args.edge,
        max_px_move=1.2,
        max_iterations=2500,
        min_iterations=40,
        convergence=0.015,
    )

    print(f"iterations={len(errors)}, final_error={errors[-1]:.4f}")
    show_result(gray, init, fitted, errors, args.output)


if __name__ == "__main__":
    main()
