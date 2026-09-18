import pyotp
import sys
import time
import argparse
import json
import os
from pathlib import Path

# Config file path
CONFIG_FILE = Path.home() / ".totp-secrets.json"

def _safe_config_path():
    """Normalize CONFIG_FILE and confine it to the user's home directory.

    Defense-in-depth guard against path traversal: explicitly rejects any
    path containing '..' segments, then asserts the resolved real path
    stays inside the home directory boundary.
    """
    base = os.path.realpath(os.path.expanduser("~"))
    raw = os.fspath(CONFIG_FILE)
    if ".." in Path(raw).parts:
        raise ValueError(f"Config path contains '..' segment: {raw}")
    resolved = os.path.realpath(raw)
    if os.path.commonpath([resolved, base]) != base:
        raise ValueError(f"Config path escapes home directory: {resolved}")
    return resolved

def load_secrets():
    try:
        path = _safe_config_path()
        if not os.path.exists(path):
            return {}
        with open(path, 'r') as f:
            return json.load(f)
    except Exception as e:
        print(f"Error loading secrets: {e}")
        return {}

def save_secrets(secrets):
    try:
        path = _safe_config_path()
        with open(path, 'w') as f:
            json.dump(secrets, f, indent=4)
        os.chmod(path, 0o600)
        print(f"Secrets saved to {path}")
    except Exception as e:
        print(f"Error saving secrets: {e}")

def generate_totp(secret):
    try:
        # Clean secret (remove spaces)
        secret = secret.replace(" ", "").upper()
        totp = pyotp.TOTP(secret)
        return totp.now()
    except Exception as e:
        return f"Error: {e}"

def add_account(name, secret):
    secrets = load_secrets()
    if name in secrets:
        print(f"Account '{name}' already exists. Use 'update' or delete it first.")
        return
    
    # Validate secret
    try:
        pyotp.TOTP(secret.replace(" ", "").upper())
    except:
        print("Invalid Base32 secret key.")
        return

    secrets[name] = secret
    save_secrets(secrets)
    print(f"Account '{name}' added successfully.")

def delete_account(name):
    secrets = load_secrets()
    if name not in secrets:
        print(f"Account '{name}' not found.")
        return
    
    del secrets[name]
    save_secrets(secrets)
    print(f"Account '{name}' deleted successfully.")

def list_accounts():
    secrets = load_secrets()
    if not secrets:
        print("No accounts found.")
        return

    print(f"{'Account':<20} | {'Code':<10} | {'Expires In':<10}")
    print("-" * 46)
    
    now = int(time.time())
    remaining = 30 - (now % 30)

    for name, secret in secrets.items():
        code = generate_totp(secret)
        print(f"{name:<20} | {code:<10} | {remaining}s")

def get_code(name):
    secrets = load_secrets()
    if name not in secrets:
        print(f"Account '{name}' not found.")
        return
    
    secret = secrets[name]
    code = generate_totp(secret)
    now = int(time.time())
    remaining = 30 - (now % 30)
    print(f"Code for {name}: {code} (Expires in {remaining}s)")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description='TOTP 2FA CLI Manager')
    subparsers = parser.add_subparsers(dest='command', help='Commands')

    # Add command
    parser_add = subparsers.add_parser('add', help='Add a new account')
    parser_add.add_argument('name', help='Account name (e.g. GitHub)')
    parser_add.add_argument('secret', help='Base32 secret key')

    # Delete command
    parser_del = subparsers.add_parser('delete', help='Delete an account')
    parser_del.add_argument('name', help='Account name')

    # List command
    parser_list = subparsers.add_parser('list', help='List all accounts and codes')

    # Get command (default if name provided directly)
    parser_get = subparsers.add_parser('get', help='Get code for specific account')
    parser_get.add_argument('name', help='Account name')

    args = parser.parse_args()

    if args.command == 'add':
        add_account(args.name, args.secret)
    elif args.command == 'delete':
        delete_account(args.name)
    elif args.command == 'list':
        list_accounts()
    elif args.command == 'get':
        get_code(args.name)
    else:
        # If no command, try to treat first arg as account name or secret?
        # Or just list?
        list_accounts()
