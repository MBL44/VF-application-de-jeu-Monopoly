from typing import Annotated

from env._base import BaseEnv
from env._mistral_secrets import WorkspaceSecret


class Env(BaseEnv):
    wallet_simulation_secret: Annotated[str, WorkspaceSecret()] = ""


env = Env()
