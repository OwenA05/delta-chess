# Makes the board textures in public/looks/textures: gray pictures that are blended onto the
# colors of the squares. Needs numpy, scipy and pillow. Run it from that folder.
#
# The random numbers are always the same, but only while they're asked for in the same order.
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

SIZE = 1024
GRAY = 131  # about the middle, which leaves the color of a square as it is


def noise(random, width, height):
    """Random blobs about this wide and high, going from about -2 to 2."""
    blobs = gaussian_filter(random.standard_normal((SIZE, SIZE)), (height, width), mode='wrap')
    return blobs / blobs.std()


def clouds(random, size, layers=6, fade=0.55):
    """Blobs with smaller and smaller ones on top, each layer fainter than the last."""
    total = sum(noise(random, size / 2**i, size / 2**i) * fade**i for i in range(layers))
    return total / total.std()


def veins(size, width, seed):
    """Thin lines where clouds cross zero, stronger in some places than in others."""
    random = np.random.default_rng(seed)
    lines = np.exp(-((clouds(random, size, layers=7, fade=0.6) / width) ** 2))
    return lines * np.clip(0.5 + noise(random, 60, 60) * 0.5, 0, 1.3)


def marble(random):
    soft = np.tanh(clouds(random, 70) * 0.8)
    soft = np.where(soft < 0, soft * 20, soft * 34)
    dark_veins = 42 * veins(110, 0.03, seed=1) + 26 * veins(60, 0.02, seed=5)
    light_veins = 40 * veins(80, 0.024, seed=2)
    return GRAY + 1 + soft - dark_veins + light_veins + 2 * noise(random, 0.8, 0.8)


def wood(random):
    down = np.arange(SIZE)[:, None] / SIZE
    bend = noise(random, 220, 90)
    rings = np.sin(down * 22 * 2 * np.pi + bend * 7 + noise(random, 340, 26) * 1.6)
    pores = np.clip(noise(random, 26, 0.9) - 1.5, 0, 2)
    grain = 6 * noise(random, 200, 2.2) + 4 * noise(random, 90, 1.2) + 10 * noise(random, 260, 90)
    return GRAY + 1 + 11 * rings + grain - 13 * pores


def stone(random):
    light = np.clip(noise(random, 2.2, 2.2) - 1.1, 0, 2)
    dark = np.clip(noise(random, 4, 4) - 1.4, 0, 2)
    return GRAY + 7 * noise(random, 1.3, 1.3) + 20 * light - 30 * dark + 9 * noise(random, 50, 50)


random = np.random.default_rng(7)
for texture in (marble, wood, stone):
    pixels = np.clip(texture(random), 0, 255).astype('uint8')
    Image.fromarray(pixels).save(f'{texture.__name__}.webp', quality=60, method=6)
