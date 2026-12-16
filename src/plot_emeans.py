"""Render B's loss and center-utilization comparisons from exported CSV files."""

import argparse
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np


ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--output-dir', type=Path, default=ROOT / 'outputs')
    args = parser.parse_args()
    output = args.output_dir
    comparison = np.genfromtxt(output / 'loss_epoch_comparison.csv', delimiter=',', names=True)
    kmeans = np.genfromtxt(output / 'kmeans_loss.csv', delimiter=',', names=True)
    revived = np.genfromtxt(output / 'emeans_loss.csv', delimiter=',', names=True)
    no_revival = np.genfromtxt(output / 'emeans_no_revival_loss.csv', delimiter=',', names=True)

    fig, (loss_ax, utilization_ax) = plt.subplots(1, 2, figsize=(11, 4.2))
    loss_ax.plot(comparison['epoch'], comparison['kmeans_loss'], label='k-means (A)', linewidth=2)
    loss_ax.plot(comparison['epoch'], comparison['emeans_loss'], label='e-means + revival', linewidth=2)
    loss_ax.plot(comparison['epoch'], comparison['emeans_no_revival_loss'], label='e-means, no revival', linewidth=1.8)
    loss_ax.set(xlabel='Epoch', ylabel='Mean squared L2 distance', title='Full-gallery training loss')
    loss_ax.grid(alpha=0.25)
    loss_ax.legend()

    utilization_ax.plot(kmeans['epoch'], kmeans['nonempty_buckets'] / 1000, label='k-means (A)', linewidth=2)
    utilization_ax.plot(revived['epoch'], revived['nonempty_buckets'] / 1000, label='e-means + revival', linewidth=2)
    utilization_ax.plot(no_revival['epoch'], no_revival['nonempty_buckets'] / 1000,
                        label='e-means, no revival', linewidth=1.8)
    utilization_ax.set(xlabel='Epoch', ylabel='Nonempty centers / 1000', title='Center utilization', ylim=(0, 1.02))
    utilization_ax.grid(alpha=0.25)
    utilization_ax.legend()
    fig.tight_layout()
    destination = output / 'emeans_curves.png'
    fig.savefig(destination, dpi=180, bbox_inches='tight')
    plt.close(fig)
    print(f'EMEANS_PLOT_COMPLETE {destination}')


if __name__ == '__main__':
    main()
