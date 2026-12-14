import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from PIL import Image, ImageDraw


class CropMiniatureTest(unittest.TestCase):
    def test_white_background_and_optional_enclosed_region(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / 'source.png'
            output = Path(directory) / 'output.png'
            image = Image.new('RGB', (200, 200), 'white')
            draw = ImageDraw.Draw(image)
            draw.rectangle((30, 30, 170, 170), fill='black')
            draw.rectangle((60, 60, 100, 100), fill='white')
            draw.rectangle((140, 140, 142, 142), fill='white')
            draw.rectangle((0, 0, 3, 3), fill='black')
            draw.rectangle((196, 196, 199, 199), fill='black')
            image.save(source)

            script = Path(__file__).with_name('cropMiniature.py')
            command = [sys.executable, str(script), str(source), str(output),
                       '0', '0', '200', '200', '--height', '200']
            subprocess.run(command, check=True, capture_output=True)
            with Image.open(output) as result:
                self.assertEqual(result.getpixel((80, 80))[3], 255)
                self.assertEqual(result.getpixel((10, 10))[3], 0)

            subprocess.run(command + ['--remove-white-islands'], check=True, capture_output=True)
            with Image.open(output) as result:
                self.assertEqual(result.getpixel((80, 80))[3], 0)
                self.assertEqual(result.getpixel((140, 140))[3], 255)
                self.assertEqual(result.getpixel((120, 120))[3], 255)


if __name__ == '__main__':
    unittest.main()
