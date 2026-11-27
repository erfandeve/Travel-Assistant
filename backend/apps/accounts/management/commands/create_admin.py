"""Create (or update) a site admin that can sign in with a username.

    python manage.py create_admin --username siteadmin            # prompts for the password
    ADMIN_PASSWORD=... python manage.py create_admin --username siteadmin --no-input

The password is never accepted as a command-line argument (it would land in shell history).
"""

import getpass
import os

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError

from apps.accounts.identifiers import normalize_email, normalize_username
from apps.accounts.models import Role


class Command(BaseCommand):
    help = "Create or update an admin account that logs in with a username."

    def add_arguments(self, parser):
        parser.add_argument("--username", required=True)
        parser.add_argument("--email", default="")
        parser.add_argument("--name", default="")
        parser.add_argument("--no-input", action="store_true", help="Read ADMIN_PASSWORD from env.")

    def handle(self, *args, **opts):
        try:
            username = normalize_username(opts["username"])
            email = normalize_email(opts["email"]) if opts["email"] else None
        except ValidationError as exc:
            raise CommandError(exc.messages[0]) from exc

        if opts["no_input"]:
            password = os.environ.get("ADMIN_PASSWORD", "")
        else:
            password = getpass.getpass("Password: ")
            if password != getpass.getpass("Password (again): "):
                raise CommandError("Passwords do not match.")
        if len(password) < 8:
            raise CommandError("Password must be at least 8 characters.")

        User = get_user_model()
        user = User.objects.filter(username=username).first() or User(username=username)
        if email:
            user.email = email
        if opts["name"]:
            user.name = opts["name"]
        user.role = Role.ADMIN
        user.is_staff = True
        user.is_superuser = True
        user.is_active = True
        user.set_password(password)
        user.save()
        self.stdout.write(self.style.SUCCESS(f"Admin '{username}' is ready."))
