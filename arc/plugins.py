"""Small, explicit extension points shared by the host and the worker."""
from dataclasses import dataclass
from typing import Callable

from . import API


class InputError(ValueError):
    """A message that can be displayed directly on the calculator."""


@dataclass(frozen=True)
class Plugin:
    id: str
    setup: Callable
    needs: tuple = ()
    api: int = API


class Registry:
    def __init__(self):
        self.installed = {}
        self.services = {}
        self.owner = None

    def add(self, group, key, value):
        if self.owner is None or (group, key) in self.services:
            raise RuntimeError(f"Invalid registration: {group}/{key}")
        self.services[group, key] = value

    def get(self, group, key):
        return self.services[group, key]

    def find(self, group, key):
        return self.services.get((group, key))

    def use(self, *plugins):
        for plugin in plugins:
            if plugin.api != API or plugin.id in self.installed:
                raise RuntimeError(f"Incompatible or duplicate plugin: {plugin.id}")
            missing = set(plugin.needs) - self.installed.keys()
            if missing:
                raise RuntimeError(f"{plugin.id} needs {missing}")
            self.owner = plugin.id
            try:
                plugin.setup(self)
            finally:
                self.owner = None
            self.installed[plugin.id] = plugin
        return self
