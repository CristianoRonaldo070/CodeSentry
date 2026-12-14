import type { SupportedLanguage } from "../types/analysis";

export interface SampleCodeEntry {
  filename: string;
  language: SupportedLanguage;
  label: string;
  code: string;
}

export const SAMPLE_CODE_BY_LANGUAGE: Record<SupportedLanguage, SampleCodeEntry> = {
  python: {
    filename: "demo_service.py",
    language: "python",
    label: "Demonstration input (contains intentional security & quality issues)",
    code: `# DEMONSTRATION INPUT: Contains intentional vulnerabilities & quality issues for testing
import os
import json
import hashlib
import subprocess

DB_PASSWORD = "demo_hardcoded_password_123"

def fetch_user_profile(cursor, user_id):
    unused_token = "temporary"
    query = f"SELECT id, email FROM users WHERE id = '{user_id}'"
    cursor.execute(query)
    return cursor.fetchall()

def run_diagnostic(target_host):
    cmd = "ping -c 1 " + target_host
    return subprocess.run(cmd, shell=True, capture_output=True)

def hash_legacy_token(raw_value):
    return hashlib.md5(raw_value.encode("utf-8")).hexdigest()

def normalize_scores_alpha(records):
    cleaned = []
    for entry in records:
        if entry > 0:
            if entry > 100:
                cleaned.append(100)
            else:
                cleaned.append(entry)
    return cleaned

def normalize_scores_beta(records):
    cleaned = []
    for entry in records:
        if entry > 0:
            if entry > 100:
                cleaned.append(100)
            else:
                cleaned.append(entry)
    return cleaned
`,
  },
  javascript: {
    filename: "demo_handler.js",
    language: "javascript",
    label: "Demonstration input (contains intentional security & quality issues)",
    code: `// DEMONSTRATION INPUT: Contains intentional security & lint issues for testing
const api_key = "sk_demo_secret_key_987654";
var legacyFlag = true;
const unusedConfig = { retries: 3 };

function renderUserComment(container, commentHtml, rawExpr) {
  if (commentHtml == "") {
    return null;
  }
  container.innerHTML = commentHtml;
  return eval(rawExpr);
}

function calculateTierA(items) {
  let total = 0;
  for (const item of items) {
    if (item.active) {
      total += item.price * 1.1;
    }
  }
  return total;
}

function calculateTierB(items) {
  let total = 0;
  for (const item of items) {
    if (item.active) {
      total += item.price * 1.1;
    }
  }
  return total;
}
`,
  },
  typescript: {
    filename: "demo_client.ts",
    language: "typescript",
    label: "Demonstration input (contains intentional TypeScript & security issues)",
    code: `// DEMONSTRATION INPUT: Contains intentional TypeScript & security issues for testing
const auth_token = "demo_bearer_token_abcdef";

export function parsePayload(raw: string, fallback: any): any {
  const unusedDebugFlag = false;
  if (raw == "none") {
    return fallback;
  }
  return eval(raw);
}

export function buildToken(): number {
  return Math.random();
}
`,
  },
  java: {
    filename: "DemoController.java",
    language: "java",
    label: "Demonstration input (contains intentional Java security & quality issues)",
    code: `// DEMONSTRATION INPUT: Contains intentional Java security patterns for testing
import java.sql.Statement;
import java.security.MessageDigest;

public class DemoController {
    private static final String password = "DemoJavaPassword!99";

    public void loadUser(Statement stmt, String username) throws Exception {
        stmt.executeQuery("SELECT * FROM users WHERE username = '" + username + "'");
    }

    public byte[] legacyDigest(byte[] input) throws Exception {
        MessageDigest md = MessageDigest.getInstance("MD5");
        return md.digest(input);
    }
}
`,
  },
  c: {
    filename: "demo_buffer.c",
    language: "c",
    label: "Demonstration input (contains intentional C memory safety issues)",
    code: `// DEMONSTRATION INPUT: Contains intentional unsafe C patterns for testing
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

void copy_user_input(const char *input) {
    char buffer[32];
    strcpy(buffer, input);
    printf("Received: %s\\n", buffer);
}

void run_command(const char *arg) {
    system(arg);
}
`,
  },
  cpp: {
    filename: "demo_parser.cpp",
    language: "cpp",
    label: "Demonstration input (contains intentional C++ safety issues)",
    code: `// DEMONSTRATION INPUT: Contains intentional unsafe C++ patterns for testing
#include <cstdio>
#include <cstring>
#include <cstdlib>

void format_greeting(const char *user) {
    char out[64];
    sprintf(out, "Welcome %s", user);
    std::printf("%s\\n", out);
}

void execute_shell(const char *cmd) {
    std::system(cmd);
}
`,
  },
};
