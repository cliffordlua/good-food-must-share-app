import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseProjectId(): string {
  if (process.env.FIREBASE_PROJECT_ID?.trim()) {
    return process.env.FIREBASE_PROJECT_ID.trim();
  }
  const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf-8');
  const parsed = JSON.parse(raw) as FirebaseAppletConfig;
  return parsed.projectId;
}

const firebaseProjectId = loadFirebaseProjectId();
const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseProjectId });
const adminAuth = getAuth(adminApp);

function getAllowedAdminEmails(): Set<string> {
  const envList = (process.env.ADMIN_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return new Set(envList);
}

interface AuthenticatedRequest extends Request {
  adminUser?: DecodedIdToken;
}

async function requireEdwardAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const allowedEmails = getAllowedAdminEmails();
  if (allowedEmails.size === 0) {
    res.status(503).json({
      error: 'Administrator access is not configured on the server. Set ADMIN_EMAILS in your server environment.',
    });
    return;
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Please sign in with Edward’s kitchen account to continue.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing authentication token.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = (decoded.email ?? '').toLowerCase();

    if (!decoded.email_verified || !allowedEmails.has(email)) {
      res.status(403).json({
        error: 'This kitchen dashboard is restricted to the authorised kitchen owner account.',
      });
      return;
    }

    req.adminUser = decoded;
    next();
  } catch (err) {
    console.error('Token verification failed:', err instanceof Error ? err.message : err);
    res.status(401).json({ error: 'Your session expired. Please sign in again.' });
  }
}

const EXTRACTION_SYSTEM_INSTRUCTION = `You are Edward's careful, warm kitchen menu assistant for "Good Food Must Share" in Singapore.
Your job is to extract structured dish listings from Edward's unstructured WhatsApp announcements and/or home-cooked food photographs.

STRICT TRUTHFULNESS RULES (CRITICAL):
1. NEVER invent, guess, or fabricate missing prices (priceSgd), portion counts (totalPortions), portion units, ingredients you cannot verify, allergens, or collection details (collectionWindow, collectionLocation).
2. If a price, quantity, collection window, collection location, or allergen list is NOT explicitly stated in the announcement text or unmistakably shown in the photo, return null for that field and list the field name in missingFields.
3. For allergens: if the announcement does not explicitly list allergens, return null for allergens (or only mention clearly visible ingredients as needing confirmation) and ALWAYS include a question in confirmationQuestions asking Edward to confirm all allergens before publishing.
4. Keep descriptions warm, appetising, and faithful to the ingredients actually mentioned or visibly evident in the dish photo.
5. Multiple dishes: if a WhatsApp announcement mentions multiple dishes (e.g. Braised Pork Belly AND Nyonya Laksa), extract each dish as a separate item in the dishes array.
6. Currency is always Singapore Dollars (SGD). Extract numeric priceSgd (e.g. 14.5 for "$14.50").`;

const EXTRACTION_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    dishes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: {
            type: Type.STRING,
            description: 'Dish name extracted from text or identified from the photograph.',
          },
          description: {
            type: Type.STRING,
            description: 'Faithful, appetising description grounded only in stated or visible details.',
          },
          category: {
            type: Type.STRING,
            enum: ['Mains', 'Noodles & Rice', 'Soups', 'Kueh & Sides'],
            description: 'Best matching menu category.',
          },
          priceSgd: {
            type: Type.NUMBER,
            nullable: true,
            description: 'Price in SGD if explicitly provided, otherwise null.',
          },
          totalPortions: {
            type: Type.INTEGER,
            nullable: true,
            description: 'Available batch portions if explicitly stated, otherwise null.',
          },
          portionUnit: {
            type: Type.STRING,
            nullable: true,
            description: 'Unit such as portion, bowl, or box of 4 if stated, otherwise null.',
          },
          collectionWindow: {
            type: Type.STRING,
            nullable: true,
            description: 'Collection time window if stated, otherwise null.',
          },
          collectionLocation: {
            type: Type.STRING,
            nullable: true,
            description: 'Collection address or lobby if stated, otherwise null.',
          },
          allergens: {
            type: Type.STRING,
            nullable: true,
            description: 'Explicitly stated allergens, otherwise null.',
          },
          dietaryNotes: {
            type: Type.STRING,
            nullable: true,
            description: 'Explicitly stated dietary notes (e.g. No pork, no lard), otherwise null.',
          },
          missingFields: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Names of fields that were missing or uncertain (priceSgd, totalPortions, collectionWindow, collectionLocation, allergens).',
          },
          confirmationQuestions: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Clear questions asking Edward to supply or verify missing details before publishing.',
          },
          confidenceNote: {
            type: Type.STRING,
            description: 'Brief note stating what came from the text vs photo.',
          },
        },
        required: [
          'name',
          'description',
          'category',
          'missingFields',
          'confirmationQuestions',
          'confidenceNote',
        ],
      },
    },
  },
  required: ['dishes'],
};

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'good-food-must-share' });
  });

  app.get('/api/auth/verify-admin', requireEdwardAdmin, (req: AuthenticatedRequest, res: Response) => {
    res.json({
      authorized: true,
      email: req.adminUser?.email ?? null,
      uid: req.adminUser?.uid ?? null,
    });
  });

  app.post('/api/gemini/extract-dish', requireEdwardAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Please set GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const { announcementText, imageBase64, imageMimeType } = (req.body ?? {}) as {
      announcementText?: unknown;
      imageBase64?: unknown;
      imageMimeType?: unknown;
    };

    const textInput = typeof announcementText === 'string' ? announcementText.trim() : '';
    if (textInput.length > 4000) {
      res.status(400).json({ error: 'Announcement text must be 4,000 characters or fewer.' });
      return;
    }

    let validImageBase64: string | null = null;
    let validImageMime: string | null = null;
    if (typeof imageBase64 === 'string' && imageBase64.length > 0) {
      if (imageBase64.length > 6_000_000) {
        res.status(400).json({ error: 'Uploaded image is too large. Please choose a smaller photo.' });
        return;
      }
      const allowedMimes = new Set(['image/jpeg', 'image/png', 'image/webp']);
      if (typeof imageMimeType !== 'string' || !allowedMimes.has(imageMimeType)) {
        res.status(400).json({ error: 'Unsupported image format. Please use JPEG, PNG, or WebP.' });
        return;
      }
      validImageBase64 = imageBase64;
      validImageMime = imageMimeType;
    }

    if (!textInput && !validImageBase64) {
      res.status(400).json({
        error: 'Please paste a WhatsApp food announcement or upload a dish photograph.',
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      if (validImageBase64 && validImageMime) {
        parts.push({
          inlineData: {
            mimeType: validImageMime,
            data: validImageBase64,
          },
        });
      }

      const promptText = textInput
        ? `Extract structured menu dish listing(s) from Edward's WhatsApp announcement${validImageBase64 ? ' and the attached food photograph' : ''}.\n\nWhatsApp announcement:\n"""\n${textInput}\n"""\n\nRemember: Never invent missing prices, portion counts, allergens, or collection details. Put null for any missing value and ask Edward to confirm.`
        : 'Identify the home-cooked dish in this photograph for Edward’s neighbourhood menu. Describe only what is visibly present, and ask Edward to supply the missing SGD price, available portion count, allergens, and collection window/location.';

      parts.push({ text: promptText });

      const modelPlans: Array<{ model: string; maxAttempts: number; baseDelayMs: number }> = [
        { model: 'gemini-4-hydrogen', maxAttempts: 3, baseDelayMs: 800 },
        { model: 'gemini-3.1-flash-lite', maxAttempts: 2, baseDelayMs: 900 },
      ];

      const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

      const classifyGeminiError = (err: unknown): {
        kind: 'transient' | 'model_not_found' | 'auth' | 'bad_request' | 'other';
        statusCode: number;
      } => {
        const record = (typeof err === 'object' && err !== null ? err : {}) as {
          status?: unknown;
          statusCode?: unknown;
          code?: unknown;
          message?: unknown;
        };
        const rawMsg =
          typeof record.message === 'string'
            ? record.message
            : err instanceof Error
              ? err.message
              : String(err);
        const upper = rawMsg.toUpperCase();
        const numericStatus =
          typeof record.status === 'number'
            ? record.status
            : typeof record.statusCode === 'number'
              ? record.statusCode
              : undefined;

        if (
          numericStatus === 403 ||
          upper.includes('PERMISSION_DENIED') ||
          upper.includes('API_KEY_INVALID') ||
          upper.includes('API KEY NOT VALID')
        ) {
          return { kind: 'auth', statusCode: 503 };
        }
        if (numericStatus === 404 || upper.includes('NOT_FOUND')) {
          return { kind: 'model_not_found', statusCode: 503 };
        }
        if (numericStatus === 400 || upper.includes('INVALID_ARGUMENT')) {
          return { kind: 'bad_request', statusCode: 400 };
        }
        if (
          numericStatus === 503 ||
          numericStatus === 429 ||
          numericStatus === 500 ||
          numericStatus === 502 ||
          numericStatus === 504 ||
          upper.includes('503') ||
          upper.includes('UNAVAILABLE') ||
          upper.includes('HIGH DEMAND') ||
          upper.includes('OVERLOADED') ||
          upper.includes('RESOURCE_EXHAUSTED') ||
          upper.includes('429') ||
          upper.includes('INTERNAL') ||
          upper.includes('ETIMEDOUT') ||
          upper.includes('ECONNRESET') ||
          upper.includes('FETCH FAILED')
        ) {
          return { kind: 'transient', statusCode: 503 };
        }
        return { kind: 'other', statusCode: 502 };
      };

      let responseText: string | undefined;
      let lastError: unknown = null;
      let lastKind: ReturnType<typeof classifyGeminiError>['kind'] = 'other';

      modelLoop: for (const plan of modelPlans) {
        for (let attempt = 0; attempt < plan.maxAttempts; attempt += 1) {
          try {
            const response = await ai.models.generateContent({
              model: plan.model,
              contents: { parts },
              config: {
                systemInstruction: EXTRACTION_SYSTEM_INSTRUCTION,
                responseMimeType: 'application/json',
                responseSchema: EXTRACTION_RESPONSE_SCHEMA,
              },
            });
            responseText = response.text;
            lastError = null;
            break modelLoop;
          } catch (err) {
            lastError = err;
            const info = classifyGeminiError(err);
            lastKind = info.kind;

            console.warn(
              `Gemini attempt ${attempt + 1}/${plan.maxAttempts} failed on ${plan.model} (${info.kind}):`,
              err instanceof Error ? err.message : err,
            );

            if (info.kind === 'auth' || info.kind === 'bad_request') {
              break modelLoop;
            }
            if (info.kind === 'model_not_found') {
              // Skip remaining retries for this model and move immediately to fallback model
              break;
            }
            if (info.kind === 'transient' && attempt + 1 < plan.maxAttempts) {
              const jitter = Math.floor(Math.random() * 250);
              const delayMs = plan.baseDelayMs * Math.pow(2, attempt) + jitter;
              await sleep(delayMs);
            }
          }
        }
      }

      if (lastError !== null || responseText === undefined) {
        if (lastKind === 'auth') {
          res.status(503).json({
            error:
              'The AI Menu Assistant could not connect using the configured Gemini API key. Please check GEMINI_API_KEY in Settings > Secrets. Your text and photo are still saved in the form.',
          });
          return;
        }
        if (lastKind === 'bad_request') {
          res.status(400).json({
            error:
              'The AI Menu Assistant could not read that image or message format. Please check your text or try a different photo—your input has been kept.',
          });
          return;
        }
        if (lastKind === 'transient' || lastKind === 'model_not_found') {
          res.status(503).json({
            error:
              'Our AI Menu Assistant is temporarily busy due to high demand, even after retrying. Your announcement text and photo are still here—please try again in a few moments, or add the dish manually in Menu & Stock.',
          });
          return;
        }
        res.status(502).json({
          error:
            'We ran into a temporary issue drafting your menu listing. Your announcement text and photo have been kept—please try again shortly.',
        });
        return;
      }

      const strippedJson = (responseText || '{"dishes":[]}')
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/, '');
      const parsed = JSON.parse(strippedJson) as { dishes?: unknown[] };
      if (!Array.isArray(parsed.dishes)) {
        res.status(502).json({
          error:
            'The AI Menu Assistant returned an unexpected format. Your input has been kept—please try drafting again.',
        });
        return;
      }

      res.json({ dishes: parsed.dishes });
    } catch (err) {
      console.error('Gemini extraction error:', err);
      res.status(500).json({
        error:
          'Unable to complete the AI draft right now. Your announcement text and photo are still preserved—please try again shortly.',
      });
    }
  });

  const isProduction = process.env.NODE_ENV === 'production';
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Good Food Must Share server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
