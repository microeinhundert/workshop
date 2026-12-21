CREATE TABLE profiles (
 owner TEXT NOT NULL, id TEXT NOT NULL, revision TEXT NOT NULL, document TEXT NOT NULL,
 PRIMARY KEY (owner,id)
);
