"""Test settings: the debug defaults, so tests need no environment."""

import os

os.environ["DJANGO_DEBUG"] = "1"

from config.settings import *  # noqa: E402, F403
