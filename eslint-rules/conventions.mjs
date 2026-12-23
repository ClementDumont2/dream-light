// Règles de lint locales (docs/conventions.md) qui demandent l'AST.
// Le sens des imports, le nommage des fichiers/classes et « pas de classe dans messages.ts »
// sont déjà vérifiés par test/architecture.test.ts : pas dupliqués ici.
import path from "node:path";

const pascal = (s) =>
  s
    .split(/[-.]/)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join("");

// Règle « interdit ce selector » : un message par règle, pas d'écrasement entre blocs de config
const syntax = (selector, message) => ({
  meta: { type: "problem", schema: [] },
  create: (ctx) => ({ [selector]: (node) => ctx.report({ node, message }) }),
});

// ── Repository methods ───────────────────────────────────────────────────
const flat = (t) => (t?.type === "TSUnionType" ? t.types : t ? [t] : []);
const isArray = (t) =>
  t.type === "TSArrayType" ||
  (t.type === "TSTypeReference" && /^(Readonly)?Array$/.test(t.typeName?.name));

const repositoryMethods = {
  meta: { type: "problem", schema: [] },
  create(ctx) {
    const entity = pascal(path.basename(ctx.filename, ".repository.ts"));
    return {
      TSInterfaceDeclaration(n) {
        const methods = n.body.body.filter(
          (m) => m.type === "TSMethodSignature" && m.key.type === "Identifier",
        );
        const names = new Set(methods.map((m) => m.key.name));
        for (const m of methods) {
          const name = m.key.name;
          const ret = m.returnType?.typeAnnotation;
          const types = flat(ret);
          const has = (k) => types.some((t) => t.type === k);
          const bad = (message) =>
            ctx.report({ node: m.key, message: `${name} : ${message}` });
          if (!/^(find|get|create|update|save|delete)/.test(name))
            bad("style CRUD (find / get / create / update / save / delete).");
          if (name.includes(entity))
            bad(
              `pas de nom d'entité « ${entity} » dans la méthode, l'interface porte le contexte.`,
            );
          if (has("TSNullKeyword")) bad("jamais null, utiliser undefined.");
          if (
            types.some(
              (t) =>
                t.type === "TSTypeReference" && t.typeName?.name === "Promise",
            )
          )
            bad("synchrone, pas de Promise « au cas où ».");
          if (name.startsWith("findAll")) {
            if (!ret || !isArray(ret))
              bad("findAll… renvoie toujours un tableau.");
          } else if (name.startsWith("find")) {
            if (!has("TSUndefinedKeyword"))
              bad("find… renvoie `T | undefined`.");
            if (names.has("get" + name.slice(4)))
              bad(
                "get… et find… pour la même chose : n'exposer que ce qui sert.",
              );
          } else if (name.startsWith("get")) {
            if (has("TSUndefinedKeyword") || has("TSVoidKeyword"))
              bad("get… renvoie la valeur ou lève une erreur.");
          } else if (name === "create") {
            if (!ret || has("TSVoidKeyword"))
              bad("create renvoie l'élément (id généré par le repository).");
          } else if (/^(update|save|delete)/.test(name)) {
            if (ret && !has("TSVoidKeyword"))
              bad(
                "renvoie void sauf si la base ajoute une valeur (eslint-disable + raison).",
              );
          }
        }
      },
    };
  },
};

// ── Use cases : méthodes ─────────────────────────────────────────────────
const useCaseMethods = {
  meta: { type: "problem", schema: [] },
  create(ctx) {
    const isExecute = ctx.filename.endsWith(".use-case.ts");
    return {
      "ExportDefaultDeclaration > ClassDeclaration, ExportNamedDeclaration > ClassDeclaration":
        (n) => {
          if (n.implements?.length)
            ctx.report({
              node: n,
              message:
                "Pas d'interface de use case tant qu'il n'y a qu'une implémentation.",
            });
          for (const m of n.body.body) {
            if (
              m.type !== "MethodDefinition" ||
              m.kind !== "method" ||
              m.key.type !== "Identifier" ||
              m.accessibility === "private" ||
              m.accessibility === "protected"
            )
              continue;
            const name = m.key.name;
            if (isExecute && name !== "execute")
              ctx.report({
                node: m.key,
                message: "Un fichier .use-case.ts n'expose que `execute()`.",
              });
            else if (/^(find|upsert|insert)/.test(name))
              ctx.report({
                node: m.key,
                message: `« ${name} » : pas de find… (get… ou list…), pas de vocabulaire technique ; nommer l'intention.`,
              });
          }
        },
    };
  },
};

// ── Messages IPC : switch exhaustif, sans cast ───────────────────────────
const isTypeSwitch = (s) =>
  s.discriminant.type === "MemberExpression" &&
  !s.discriminant.computed &&
  s.discriminant.property.name === "type";
const flatten = (stmts) =>
  stmts.flatMap((s) => (s.type === "BlockStatement" ? flatten(s.body) : [s]));
const isNeverGuard = (s) =>
  (s.type === "VariableDeclaration" &&
    s.declarations.some(
      (d) => d.id.typeAnnotation?.typeAnnotation.type === "TSNeverKeyword",
    )) ||
  (s.type === "ExpressionStatement" &&
    s.expression.callee?.name === "assertNever") ||
  (s.type === "ThrowStatement" &&
    s.argument?.arguments?.[0]?.name === "assertNever");

const exhaustiveSwitch = {
  meta: { type: "problem", schema: [] },
  create(ctx) {
    let depth = 0;
    return {
      SwitchStatement(n) {
        if (!isTypeSwitch(n)) return;
        depth++;
        const def = n.cases.find((c) => !c.test);
        if (!def || !flatten(def.consequent).some(isNeverGuard))
          ctx.report({
            node: n,
            message:
              "switch (x.type) : `default` doit affecter à une variable `never` (ex : `const _: never = msg`) pour casser la compilation si un message est oublié.",
          });
      },
      "SwitchStatement:exit": (n) => isTypeSwitch(n) && depth--,
      TSAsExpression(n) {
        if (
          depth &&
          !(
            n.typeAnnotation.type === "TSTypeReference" &&
            n.typeAnnotation.typeName.name === "const"
          )
        )
          ctx.report({
            node: n,
            message:
              "Pas de cast dans un switch sur `type` : l'union discriminée affine le type.",
          });
      },
    };
  },
};

export default {
  rules: {
    "repository-methods": repositoryMethods,
    "use-case-methods": useCaseMethods,
    "exhaustive-type-switch": exhaustiveSwitch,
    "no-numeric-ids": syntax(
      "Identifier[name=/^id$|Id$/] > TSTypeAnnotation > TSNumberKeyword",
      "Les ids sont des strings (UUID), jamais des number (conventions : Ids).",
    ),
    "no-db-generated-ids": syntax(
      "Identifier[name='lastInsertRowid'], Literal[value=/AUTOINCREMENT/i], TemplateElement[value.raw=/AUTOINCREMENT/i]",
      "L'id est un UUID généré par l'application (randomUUID), pas par la base.",
    ),
    "no-bare-throw": syntax(
      "ThrowStatement > Literal, ThrowStatement > TemplateLiteral, NewExpression[callee.name='Error'][arguments.length=0]",
      "Lever une `Error` avec un message clair (il traverse l'IPC sous forme de texte).",
    ),
    "no-error-class-in-adapters": syntax(
      "ClassDeclaration[superClass.name=/Error$/]",
      "Une classe d'erreur se définit dans `application`, jamais dans un adapter.",
    ),
    "single-dmx-writer": syntax(
      "MemberExpression[property.name='update'][object.type='MemberExpression'][object.property.name='dmx']",
      "Seul `ControlLights.write` écrit sur le port Dmx (un seul point d'écriture).",
    ),
    "no-magic-channels": syntax(
      "Literal[value=14], Literal[value=16]",
      "Nombre de canaux : utiliser FIXTURE_CHANNELS de shared/dmx.ts, jamais 14 / 16 en dur.",
    ),
  },
};
