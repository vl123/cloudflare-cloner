import chalk from 'chalk';
import ora from 'ora';

export class Logger {
  constructor() {
    this.spinner = null;
  }

  info(message) {
    if (this.spinner) {
      this.spinner.info(chalk.blue(`ℹ ${message}`));
    } else {
      console.log(chalk.blue(`ℹ ${message}`));
    }
  }

  success(message) {
    if (this.spinner) {
      this.spinner.succeed(chalk.green(`✓ ${message}`));
      this.spinner = null;
    } else {
      console.log(chalk.green(`✓ ${message}`));
    }
  }

  error(message) {
    if (this.spinner) {
      this.spinner.fail(chalk.red(`✗ ${message}`));
      this.spinner = null;
    } else {
      console.log(chalk.red(`✗ ${message}`));
    }
  }

  warn(message) {
    if (this.spinner) {
      this.spinner.warn(chalk.yellow(`⚠ ${message}`));
    } else {
      console.log(chalk.yellow(`⚠ ${message}`));
    }
  }

  dryRun(message) {
    console.log(chalk.gray(`[DRY RUN] ${message}`));
  }

  startSpinner(message) {
    this.spinner = ora(message).start();
  }

  stopSpinner() {
    if (this.spinner) {
      this.spinner.stop();
      this.spinner = null;
    }
  }

  section(title) {
    console.log('\n' + chalk.bold.underline(title));
  }

  divider() {
    console.log(chalk.gray('─'.repeat(60)));
  }
}