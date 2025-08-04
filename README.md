# Cloudflare Cloner

A comprehensive Node.js tool to clone all settings from one Cloudflare domain to another (or multiple domains). This tool supports cloning DNS records, security settings, WAF rules, workers routes, page rules, and much more.

## Features

- **DNS Records**: Clone all DNS records with automatic domain name adjustments
- **Zone Settings**: Clone general zone settings (SSL, minification, caching, etc.)
- **Page Rules**: Clone URL-based rules for caching, redirects, etc.
- **Firewall Rules**: Clone custom firewall rules and filters
- **WAF Rules**: Clone Web Application Firewall rules and settings
- **Workers Routes**: Clone Cloudflare Workers routes configuration
- **SSL/TLS**: Clone SSL/TLS settings (note: custom certificates require manual upload)
- **Access Rules**: Clone IP, ASN, and country-based access rules
- **Advanced Rules**: Clone Origin, Transform, and Redirect rules
- **Dry Run Mode**: Preview what would be cloned without making any changes
- **Selective Cloning**: Choose specific features to clone
- **Detailed Error Messages**: Shows both user-friendly messages and detailed Cloudflare API errors

## Installation

1. Clone this repository:
```bash
git clone <repository-url>
cd cloudflare-copy
```

2. Install dependencies:
```bash
npm install
```

3. Create a `.env` file based on the example:
```bash
cp example.env .env
```

4. Edit `.env` with your Cloudflare credentials and domains:
```env
# Cloudflare API credentials
CLOUDFLARE_API_TOKEN=your_api_token_here
# OR use email + key
CLOUDFLARE_EMAIL=your_email@example.com
CLOUDFLARE_API_KEY=your_api_key_here

# Source domain to copy from
SOURCE_DOMAIN=source-domain.com

# Target domains to copy to (comma-separated)
TARGET_DOMAINS=target1.com,target2.com

# Dry run mode (true/false)
DRY_RUN=false
```

## Getting Cloudflare API Credentials

### Option 1: API Token (Recommended)
1. Go to [Cloudflare Dashboard](https://dash.cloudflare.com/profile/api-tokens)
2. Click "Create Token"
3. Use the "Custom token" template
4. Set permissions:
   - Zone:Zone:Read
   - Zone:Zone Settings:Edit
   - Zone:DNS:Edit
   - Zone:Firewall Services:Edit
   - Zone:Workers Routes:Edit
   - Zone:SSL and Certificates:Edit
5. Include all zones or specific zones you want to copy

### Option 2: Global API Key
1. Go to [Cloudflare Dashboard](https://dash.cloudflare.com/profile/api-tokens)
2. View your Global API Key
3. Use with your email address

## Usage

### Clone all settings from one domain to another
```bash
npm start clone
```

### Run in dry mode (preview changes without applying them)
```bash
npm run dry-run
# OR
node index.js clone --dry-run
```

### Clone with command line options
```bash
node index.js clone -s source.com -t target1.com,target2.com -d
```

### Clone only specific features
```bash
node index.js clone -f dns,pageRules,waf
```

### Skip domain-specific DNS records
```bash
node index.js clone --skip-domain-specific
```

### Show available settings for a domain
```bash
node index.js show example.com
```

### List all available features
```bash
node index.js list-features
```

## Command Line Options

### `clone` command
- `-s, --source <domain>`: Source domain to clone from
- `-t, --targets <domains>`: Target domains to clone to (comma-separated)
- `-d, --dry-run`: Run in dry mode (show what would be cloned)
- `-f, --features <features>`: Specific features to clone (comma-separated)
- `--include-account-rules`: Include account-level access rules (apply to all websites in account)
- `--duplicate-handling <strategy>`: How to handle existing settings: `skip`, `update`, `force` (default: `skip`)
- `--skip-domain-specific`: Skip domain-specific DNS records (DKIM, DMARC, verification records)

### Available Features
- `dns` - DNS Records
- `zoneSettings` - Zone Settings
- `pageRules` - Page Rules
- `firewallRules` - Firewall Rules
- `waf` - WAF Rules
- `workersRoutes` - Workers Routes
- `ssl` - SSL/TLS Settings
- `accessRules` - Access Rules
- `advancedRules` - Advanced Rules (Origin, Transform, Redirect)

## Examples

### Copy everything from one domain to another
```bash
node index.js copy -s example.com -t example.org
```

### Copy only DNS and Page Rules
```bash
node index.js copy -s example.com -t example.org -f dns,pageRules
```

### Preview what would be copied (dry run)
```bash
node index.js copy -s example.com -t example.org -d
```

### Copy to multiple domains
```bash
node index.js copy -s example.com -t "example.org,example.net,example.io"
```

### Skip problematic features (for Free/Pro plans)
```bash
node index.js copy -s example.com -t example.org -f "dns,zoneSettings,pageRules,accessRules"
```

### Include account-level access rules
```bash
node index.js copy -s example.com -t example.org --include-account-rules
```

### Handle existing settings/duplicates
```bash
# Skip duplicates (default)
node index.js copy -s example.com -t example.org --duplicate-handling skip

# Update existing settings with new values
node index.js copy -s example.com -t example.org --duplicate-handling update

# Force create duplicates anyway
node index.js copy -s example.com -t example.org --duplicate-handling force
```

## Important Notes

1. **Custom SSL Certificates**: Private keys cannot be exported for security reasons. You'll need to manually upload custom certificates to target domains.

2. **Workers Scripts**: This tool copies Workers routes but not the actual Workers scripts. Deploy Workers scripts separately.

3. **Rate Limits**: Be aware of Cloudflare API rate limits. The tool handles pagination but may hit rate limits for large zones.

4. **Domain Verification**: Ensure target domains are already added to your Cloudflare account before copying.

5. **Plan Limitations**: Some features may require specific Cloudflare plans. The tool will skip features not available on your plan.

6. **Access Rules**: By default, only zone-specific access rules are copied. Account-level rules (that apply to "All websites in account") are skipped since they would already be active on the target domain. Use `--include-account-rules` to copy them anyway.

7. **Duplicate Handling**: The tool can detect existing settings in target domains and handle them intelligently:
   - `skip` (default): Skip identical settings, warn about conflicts
   - `update`: Update existing settings with new values from source
   - `force`: Create duplicates anyway (may cause conflicts)

**Note**: Zone Settings always overwrite existing values because they are singular configurations (e.g., one SSL mode, one cache level). This is the expected behavior when copying domain configurations.

### Duplicate Detection Status
| Feature | Duplicate Detection | Notes |
|---------|-------------------|-------|
| DNS Records | ✅ **Full** | Smart duplicate detection: allows multiple NS/TXT/MX records |
| Zone Settings | ✅ **Overwrites** | Always updates existing values (correct behavior) |
| Page Rules | ✅ **Full** | Detects existing rules, handles updates/skips |
| Firewall Rules | ✅ **Full** | Auto-fallback to Custom Rules API for modern zones |
| Access Rules | ✅ **API-level** | Cloudflare API prevents duplicates |
| Workers Routes | ✅ **Full** | Detects existing routes, handles updates/skips |
| WAF Rules | ⚠️ **Overwrites** | Updates existing rule modes |
| Advanced Rules | ⚠️ **Replaces** | Overwrites entire rulesets |

## Troubleshooting

### Understanding Error Messages

The tool provides both user-friendly error messages and detailed Cloudflare API errors:

```
⚠ WAF settings skipped - insufficient permissions or plan not supported
ℹ WAF features require Pro plan or higher and specific API permissions
✗ API Error: WAF is deprecated for this zone, Managed Rulesets should be used instead (Code: 1040)
✗ HTTP Status: 403
```

- **Yellow ⚠**: Warning with explanation
- **Blue ℹ**: Additional context/information  
- **Red ✗**: Detailed API error with error code and HTTP status

### Common Issues and Solutions

#### WAF Settings (403 Forbidden)
- **Cause**: WAF features require Pro plan or higher, or legacy WAF is deprecated
- **Common Error**: `Code: 1040` - WAF is deprecated, use Managed Rulesets instead
- **Solution**: Upgrade to Pro/Business/Enterprise plan or exclude WAF: `-f dns,pageRules,accessRules`
- **API Permissions**: Ensure token has `Zone:Firewall Services:Edit`

#### SSL/TLS Settings (400 Bad Request)  
- **Cause**: SSL settings may conflict with current certificate configuration or plan limitations
- **Common Error**: `Code: 1011` - Plan doesn't allow custom certificates
- **Solution**: Check target domain has proper SSL certificate installed first or upgrade plan
- **Note**: Some SSL modes require specific certificate types

#### "Zone not found" error
- Ensure the domain is added to your Cloudflare account
- Check that your API token has access to the zone
- Verify domain spelling and that it's active in Cloudflare

#### Rate Limiting
- The tool handles pagination automatically
- For large zones, the process may take several minutes
- If you hit rate limits, wait a few minutes and retry

#### Plan-Specific Features
| Feature | Required Plan | Notes |
|---------|---------------|-------|
| WAF Rules | Pro+ | Web Application Firewall |
| Load Balancers | Business+ | Load balancing configuration |
| Advanced Rules | Pro+ | Transform, Origin, Redirect rules |
| Custom Certificates | Pro+ | Upload custom SSL certificates |

#### DNS Records Support
- **Smart Duplicate Detection**: Understands DNS record behavior
  - **Multiple Records Allowed**: NS, TXT, and MX records can have multiple entries with same name but different content
  - **Single Records Protected**: A, AAAA, CNAME records prevent conflicts when names match
- **Content-Based Matching**: For multi-record types, only considers exact content + name matches as duplicates
- **All Properties Checked**: Compares TTL, priority, proxied status for complete duplicate detection
- **Domain-Specific Filtering**: Optional `--skip-domain-specific` flag excludes DKIM, DMARC, and verification records

#### Firewall Rules Support
- **Smart API Detection**: Automatically detects if zone uses legacy Firewall Rules or modern Custom Rules
- **Seamless Fallback**: Falls back to Custom Rules API when legacy API is unavailable
- **Full Compatibility**: Works with both old and new Cloudflare zones
- **IP Lists Warning**: Rules referencing IP lists (e.g., `$uptimerobot_ipv4`) will show warnings if lists don't exist on target zone
- **Duplicate Handling**: Supports skip/update/force strategies for both API types

#### Partial Success
- The tool is designed to continue even if some features fail
- Check the output for warnings about skipped features
- You can copy specific features only: `-f dns,pageRules,accessRules`

## License

MIT